import { accessSync, constants, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import type { RuntimeKind } from '@murr/contracts/server/machines';

import { RuntimeLockFailedException } from '../../application/exceptions/index.js';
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
    const path = join(this.folder, `${kind}.lock`);
    try {
      mkdirSync(this.folder, { recursive: true });
      const file = openLocked(path, transaction, timeout);
      return { release: () => file.close() };
    } catch (error) {
      if (isBusy(error)) return null;
      throw new RuntimeLockFailedException(path, error);
    }
  }
}

const openLocked = (
  path: string,
  transaction: string,
  timeout: number,
): DatabaseSync => {
  // Файл только для чтения SQLite открыл бы без ошибки, но не заблокировал бы.
  if (existsSync(path)) accessSync(path, constants.W_OK);

  const file = new DatabaseSync(path, { timeout });
  try {
    file.exec(transaction);
    return file;
  } catch (error) {
    file.close();
    throw error;
  }
};

const isBusy = (error: unknown): boolean =>
  error instanceof Error && 'errcode' in error && error.errcode === SQLITE_BUSY;
