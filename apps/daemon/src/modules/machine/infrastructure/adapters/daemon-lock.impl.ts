import { join } from 'node:path';

import { lockFile, type FileLock } from '../../../../shared/file-lock.js';
import {
  DaemonAlreadyRunning,
  DaemonLockFailed,
} from '../../application/exceptions/index.js';
import { DaemonLock } from '../../application/ports/index.js';

/** Без ожидания два daemon, запущенные разом, помешали бы друг другу оба. */
const STARTING_TIMEOUT_MS = 300;

export class DaemonLockImpl extends DaemonLock {
  private readonly path: string;
  private lock: FileLock | null = null;

  constructor(directory: string) {
    super();
    this.path = join(directory, 'daemon.lock');
  }

  public override get isAcquired(): boolean {
    return !!this.lock;
  }

  public override async acquire(): Promise<void> {
    this.lock = this.tryLock();
    if (!this.lock) throw new DaemonAlreadyRunning();
  }

  public override async release(): Promise<void> {
    this.lock?.release();
    this.lock = null;
  }

  private tryLock(): FileLock | null {
    try {
      return lockFile(this.path, {
        mode: 'exclusive',
        timeoutMs: STARTING_TIMEOUT_MS,
      });
    } catch (error) {
      throw new DaemonLockFailed(this.path, error);
    }
  }
}
