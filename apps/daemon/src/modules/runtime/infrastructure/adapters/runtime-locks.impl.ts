import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import type { RuntimeKind } from '@murr/contracts/server/machines';

import {
  RuntimeLocks,
  type RuntimeLock,
} from '../../application/ports/index.js';

const SQLITE_BUSY = 5;
/** Другой процесс, проверяя, свободен ли runtime, занимает файл на мгновение. */
const WORK_TIMEOUT_MS = 50;

/** Блокирует файлы через SQLite: так это работает на всех системах. */
export class RuntimeLocksImpl extends RuntimeLocks {
  constructor(private readonly folder: string) {
    super();
  }

  public override lockForWork(kind: RuntimeKind): RuntimeLock | null {
    // Общую блокировку SQLite берёт не на BEGIN, а на первом чтении.
    return this.lock(
      kind,
      'BEGIN; SELECT count(*) FROM sqlite_master',
      WORK_TIMEOUT_MS,
    );
  }

  public override lockForUpdate(kind: RuntimeKind): RuntimeLock | null {
    return this.lock(kind, 'BEGIN EXCLUSIVE', 0);
  }

  private lock(
    kind: RuntimeKind,
    transaction: string,
    timeout: number,
  ): RuntimeLock | null {
    mkdirSync(this.folder, { recursive: true });
    const file = new DatabaseSync(join(this.folder, `${kind}.lock`), {
      timeout,
    });
    try {
      file.exec(transaction);
      return { release: () => file.close() };
    } catch (error) {
      file.close();
      if (isBusy(error)) return null;
      throw error;
    }
  }
}

const isBusy = (error: unknown): boolean =>
  error instanceof Error && 'errcode' in error && error.errcode === SQLITE_BUSY;
