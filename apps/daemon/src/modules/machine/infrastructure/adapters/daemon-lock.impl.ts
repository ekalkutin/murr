import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { DaemonAlreadyRunning } from '../../application/exceptions/index.js';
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
    const file = new DatabaseSync(this.path, { timeout: STARTING_TIMEOUT_MS });
    try {
      file.exec('BEGIN EXCLUSIVE');
    } catch (error) {
      file.close();
      throw isBusy(error) ? new DaemonAlreadyRunning() : error;
    }
    this.file = file;
  }

  public override async release(): Promise<void> {
    this.file?.close();
    this.file = null;
  }
}

const isBusy = (error: unknown) =>
  error instanceof Error && 'errcode' in error && error.errcode === SQLITE_BUSY;
