import { setTimeout as wait } from 'node:timers/promises';

import { Injectable } from '@nestjs/common';

import type { RuntimeKind } from '@murr/contracts/server/machines';

import { RuntimeSessions } from '../sessions/index.js';

/** Обновлять runtime может и другой процесс Murr, поэтому проверяем сами. */
const CHECK_INTERVAL_MS = 1_000;

@Injectable()
export class WaitForRuntimeUpdateUseCase {
  constructor(private readonly sessions: RuntimeSessions) {}

  /** Завершается, когда не обновляются ни runtime, ни Murr, а после отмены — ошибкой. */
  public async execute(kind: RuntimeKind, signal: AbortSignal): Promise<void> {
    for (;;) {
      signal.throwIfAborted();
      if (this.sessions.canWork(kind)) return;
      await wait(CHECK_INTERVAL_MS, undefined, { signal });
    }
  }
}
