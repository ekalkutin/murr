import {
  closeSync,
  constants,
  fstatSync,
  lstatSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
  type Stats,
} from 'node:fs';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';

import {
  MAIN_MEMORY_FILE,
  maxMemorySizeOf,
  memoryFileSchema,
  MemoryLimits,
  memorySizeOf,
  type MemoryFileInfoDto,
} from '@murr/contracts/daemon/chats';

import { lockFile, type FileLock } from '../../../shared/file-lock.js';
import type { MainMemory } from '../domain/describe-memory.js';
import { MemoryException, MemoryProblem } from '../domain/memory.exception.js';

const FOLDER = 'memory';
const LOCK_FILE = '.lock';
const LOCK_TIMEOUT_MS = 5_000;
const LOCK_RETRY_MS = 20;
const OWNER_ONLY_DIRECTORY = 0o700;
const OWNER_ONLY_FILE = 0o600;
/** Больше читать незачем: предел в десятки раз меньше. */
const READ_MAX_BYTES = 1024 * 1024;

/**
 * Память агента в его личной папке. Меняют её разные процессы: daemon и
 * инструмент в каждой сессии. По ссылкам не ходит: иначе через Web открылся бы
 * любой файл пользователя.
 */
export class MemoryFolder {
  private readonly path: string;

  constructor(agentFolder: string) {
    this.path = join(agentFolder, FOLDER);
  }

  /** Сначала главный файл, потом темы по алфавиту. */
  public list(): MemoryFileInfoDto[] {
    if (!this.exists()) return [];
    return readdirSync(this.path)
      .filter((name) => memoryFileSchema.safeParse(name).success)
      .toSorted(mainFirst)
      .flatMap((file) => {
        const stats = statOf(join(this.path, file));
        if (!stats?.isFile()) return [];
        return {
          file,
          sizeBytes: stats.size,
          updatedAt: stats.mtime.toISOString(),
        };
      });
  }

  public readMain(): MainMemory {
    return {
      text: this.read(MAIN_MEMORY_FILE) ?? '',
      topics: this.topics(),
    };
  }

  /** `null`, если такого файла нет. */
  public read(file: string): string | null {
    const path = this.pathOf(file);
    if (!this.exists()) return null;

    const descriptor = openWithoutLinks(path);
    if (descriptor === null) return null;
    try {
      const stats = fstatSync(descriptor);
      if (!stats.isFile() || stats.size > READ_MAX_BYTES) throw unreadable();
      return decode(readFileSync(descriptor));
    } finally {
      closeSync(descriptor);
    }
  }

  /**
   * Пока `edit` решает, каким будет текст, никто другой файл не изменит. Пустой
   * текст удаляет файл. Возвращает то, что осталось в файле.
   */
  public async change(
    file: string,
    edit: (text: string | null) => string,
  ): Promise<string | null> {
    const path = this.pathOf(file);
    mkdirSync(this.path, { recursive: true, mode: OWNER_ONLY_DIRECTORY });
    this.exists();

    const lock = await this.lock();
    try {
      const current = this.read(file);
      const text = edit(current);
      if (text === (current ?? '')) return current;
      if (!text) {
        rmSync(path);
        return null;
      }

      this.checkLimits(file, text, current);
      this.write(file, text);
      return text;
    } finally {
      lock.release();
    }
  }

  private topics(): string[] {
    return this.list()
      .map(({ file }) => file)
      .filter((file) => file !== MAIN_MEMORY_FILE);
  }

  private checkLimits(
    file: string,
    text: string,
    current: string | null,
  ): void {
    const size = memorySizeOf(text);
    const limit = maxMemorySizeOf(file);
    // Слишком большой файл можно сокращать и по частям.
    const isShorter = current !== null && size < memorySizeOf(current);
    if (size > limit && !isShorter)
      throw new MemoryException(
        MemoryProblem.TooLarge,
        `${file} would be ${size} bytes, the limit is ${limit}. Shorten it or move details to a topic.`,
      );

    const isNewTopic = current === null && file !== MAIN_MEMORY_FILE;
    if (isNewTopic && this.topics().length >= MemoryLimits.topicsMaxCount)
      throw new MemoryException(
        MemoryProblem.Full,
        `There are already ${MemoryLimits.topicsMaxCount} topics. Merge or remove some.`,
      );
  }

  /** Читатель увидит файл целиком: прежний или новый. */
  private write(file: string, text: string): void {
    const temporaryPath = join(this.path, `.${file}.tmp`);
    // Мог остаться, если запись оборвалась.
    rmSync(temporaryPath, { recursive: true, force: true });
    try {
      writeFileSync(temporaryPath, text, {
        flag: 'wx',
        mode: OWNER_ONLY_FILE,
        flush: true,
      });
      renameSync(temporaryPath, this.pathOf(file));
    } catch (error) {
      rmSync(temporaryPath, { force: true });
      throw error;
    }
  }

  private async lock(): Promise<FileLock> {
    const path = join(this.path, LOCK_FILE);
    const deadline = Date.now() + LOCK_TIMEOUT_MS;
    while (true) {
      const stats = statOf(path);
      if (stats && !stats.isFile()) throw unreadable();
      // Сама блокировка ждёт, не отпуская поток, а в нём работают все агенты.
      const lock = lockFile(path, { mode: 'exclusive', timeoutMs: 0 });
      if (lock) return lock;
      if (Date.now() > deadline) throw new Error(`${path} is locked`);
      await wait(LOCK_RETRY_MS);
    }
  }

  private exists(): boolean {
    const stats = statOf(this.path);
    if (stats && !stats.isDirectory()) throw unreadable();
    return !!stats;
  }

  private pathOf(file: string): string {
    return join(this.path, memoryFileSchema.parse(file));
  }
}

const mainFirst = (a: string, b: string): number =>
  Number(b === MAIN_MEMORY_FILE) - Number(a === MAIN_MEMORY_FILE) ||
  (a < b ? -1 : 1);

const codeOf = (error: unknown): unknown =>
  error instanceof Error && 'code' in error ? error.code : null;

const statOf = (path: string): Stats | undefined =>
  lstatSync(path, { throwIfNoEntry: false });

/** `O_NONBLOCK` нужен, чтобы не зависнуть, если вместо файла канал. */
const openWithoutLinks = (path: string): number | null => {
  try {
    return openSync(
      path,
      constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
    );
  } catch (error) {
    if (codeOf(error) === 'ENOENT') return null;
    if (codeOf(error) === 'ELOOP' || codeOf(error) === 'ENXIO')
      throw unreadable();
    throw error;
  }
};

const decode = (content: Buffer): string => {
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(
      content,
    );
  } catch {
    throw unreadable();
  }
};

const unreadable = (): MemoryException =>
  new MemoryException(
    MemoryProblem.Unreadable,
    'The memory cannot be used: there is a link, a folder or something else in place of a text file.',
  );
