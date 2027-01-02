import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

import type { RuntimeKind } from '@murr/contracts/server/machines';

import { lockFile } from '../../../../shared/file-lock.js';
import { RuntimeLockFailedException } from '../../application/exceptions/index.js';
import {
  RuntimeLocks,
  type RuntimeLock,
} from '../../application/ports/index.js';

/** Другой процесс, проверяя, свободен ли runtime, занимает файл на мгновение. */
const WORK_TIMEOUT_MS = 50;

export class RuntimeLocksImpl extends RuntimeLocks {
  constructor(private readonly folder: string) {
    super();
  }

  public override lockForWork(kind: RuntimeKind): RuntimeLock | null {
    return this.lock(kind, 'shared', WORK_TIMEOUT_MS);
  }

  public override lockForUpdate(kind: RuntimeKind): RuntimeLock | null {
    return this.lock(kind, 'exclusive', 0);
  }

  private lock(
    kind: RuntimeKind,
    mode: 'shared' | 'exclusive',
    timeoutMs: number,
  ): RuntimeLock | null {
    const path = join(this.folder, `${kind}.lock`);
    try {
      mkdirSync(this.folder, { recursive: true });
      return lockFile(path, { mode, timeoutMs });
    } catch (error) {
      throw new RuntimeLockFailedException(path, error);
    }
  }
}
