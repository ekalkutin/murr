import { setTimeout as wait } from 'node:timers/promises';

import { Injectable } from '@nestjs/common';

import type { RuntimeKind } from '@murr/contracts/server/machines';

import { RuntimeLocks } from '../ports/index.js';

/** Обновлять runtime может и другой процесс Murr, поэтому проверяем сами. */
const CHECK_INTERVAL_MS = 1_000;

@Injectable()
export class WaitForRuntimeUpdateUseCase {
  constructor(private readonly locks: RuntimeLocks) {}

  /** Завершается, когда runtime не обновляется, а после отмены — ошибкой. */
  public async execute(kind: RuntimeKind, signal: AbortSignal): Promise<void> {
    for (;;) {
      signal.throwIfAborted();
      const lock = this.locks.lockForWork(kind);
      if (lock) return lock.release();
      await wait(CHECK_INTERVAL_MS, undefined, { signal });
    }
  }
}
