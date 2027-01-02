import { Transform } from 'node:stream';
import { buffer } from 'node:stream/consumers';
import { pipeline } from 'node:stream/promises';
import { createGunzip } from 'node:zlib';

import { extract } from 'tar-stream';

import { ChatsErrorCode } from '@murr/contracts/daemon/chats';

import type { PackedFile } from '../domain/skill-package.js';
import { SkillException } from '../domain/skill.exception.js';

/** Маленький архив может развернуться в терабайты. */
const MAX_UNPACKED_BYTES = 1024 * 1024 * 1024;
const MAX_ENTRIES = 200_000;
/** С обычными 16 КБ распаковка вдвое медленнее. */
const CHUNK_BYTES = 256 * 1024;

export type ArchiveEntry = PackedFile & Readonly<{ content: Buffer | null }>;

/**
 * Читает `.tar.gz` с GitHub, на диск ничего не кладёт. Содержимое оставляет
 * только у тех файлов, которые выбрал `isWanted`.
 */
export const readArchive = async (
  archive: Buffer,
  isWanted: (file: PackedFile) => boolean,
  maxUnpackedBytes = MAX_UNPACKED_BYTES,
): Promise<ArchiveEntry[]> => {
  const entries: ArchiveEntry[] = [];
  const tar = extract();
  let count = 0;
  tar.on('entry', ({ name, size, type, mode }, stream, next) => {
    if (++count > MAX_ENTRIES) return tar.destroy(tooLarge());
    if (type === 'directory') return skip();

    const file: PackedFile = {
      path: withoutRoot(name),
      sizeBytes: size ?? 0,
      isFile: type === 'file' || type === 'contiguous-file',
      isExecutable: !!((mode ?? 0) & 0o111),
    };
    if (!file.isFile || !isWanted(file)) {
      entries.push({ ...file, content: null });
      return skip();
    }
    buffer(stream).then(
      (content) => {
        entries.push({ ...file, content });
        next();
      },
      (error) => tar.destroy(error),
    );

    function skip(): void {
      stream.on('end', next);
      stream.resume();
    }
  });

  try {
    await pipeline(
      [archive],
      createGunzip({ chunkSize: CHUNK_BYTES }),
      limitSize(maxUnpackedBytes),
      tar,
    );
  } catch (error) {
    if (error instanceof SkillException) throw error;
    throw new SkillException(ChatsErrorCode.SkillSourceUnavailable, {
      cause: error,
    });
  }
  return entries;
};

/** GitHub кладёт всё в одну папку с именем репозитория. */
const withoutRoot = (name: string): string => name.slice(name.indexOf('/') + 1);

const limitSize = (maxBytes: number): Transform => {
  let size = 0;
  return new Transform({
    transform(chunk: Buffer, _, done) {
      size += chunk.length;
      if (size > maxBytes) done(tooLarge());
      else done(null, chunk);
    },
  });
};

const tooLarge = () => new SkillException(ChatsErrorCode.SkillSourceTooLarge);
