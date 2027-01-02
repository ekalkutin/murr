import { accessSync, constants, existsSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import {
  DaemonAlreadyRunning,
  DaemonLockFailed,
} from '../../application/exceptions/index.js';
import { DaemonLock } from '../../application/ports/index.js';

const SQLITE_BUSY = 5;
/** Без ожидания два daemon, запущенные разом, помешали бы друг другу оба. */
const STARTING_TIMEOUT_MS = 300;

/**
 * Держит блокировку файла через SQLite: она работает на всех системах и
 * пропадает вместе с процессом, даже если он упал.
 */
export class DaemonLockImpl extends DaemonLock {
  private readonly path: string;
  private file: DatabaseSync | null = null;

  constructor(directory: string) {
    super();
    this.path = join(directory, 'daemon.lock');
  }

  public override get isAcquired(): boolean {
    return !!this.file;
  }

  public override async acquire(): Promise<void> {
    try {
      this.file = lock(this.path);
    } catch (error) {
      throw isBusy(error)
        ? new DaemonAlreadyRunning()
        : new DaemonLockFailed(this.path, error);
    }
  }

  public override async release(): Promise<void> {
    this.file?.close();
    this.file = null;
  }
}

const lock = (path: string): DatabaseSync => {
  // Файл только для чтения SQLite открыл бы без ошибки, но не заблокировал бы.
  if (existsSync(path)) accessSync(path, constants.W_OK);

  const file = new DatabaseSync(path, { timeout: STARTING_TIMEOUT_MS });
  try {
    fillOnce(file);
    file.exec('BEGIN EXCLUSIVE');
    return file;
  } catch (error) {
    file.close();
    throw error;
  }
};

/** Пустой файл SQLite заполнял бы при каждом запуске, а диск бывает полон. */
const fillOnce = (file: DatabaseSync): void => {
  const isEmpty = !file.prepare('PRAGMA user_version').get()?.user_version;
  if (isEmpty) file.exec('PRAGMA user_version = 1');
};

const isBusy = (error: unknown) =>
  error instanceof Error && 'errcode' in error && error.errcode === SQLITE_BUSY;
