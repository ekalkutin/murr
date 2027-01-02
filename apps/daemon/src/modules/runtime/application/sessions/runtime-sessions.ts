import { Injectable } from '@nestjs/common';

import type { RuntimeKind } from '@murr/contracts/server/machines';

import { RuntimeUpdatingException } from '../exceptions/index.js';
import { RuntimeLocks, type RuntimeSession } from '../ports/index.js';

import { GuardedSession } from './guarded-session.js';

/** Открытые сессии этого процесса. */
@Injectable()
export class RuntimeSessions {
  private readonly sessions = new Set<GuardedSession>();

  constructor(private readonly locks: RuntimeLocks) {}

  /** Не открывает, пока runtime обновляется, и не даёт обновлять его самому. */
  public async open(
    kind: RuntimeKind,
    openSession: () => Promise<RuntimeSession>,
  ): Promise<RuntimeSession> {
    const lock = this.locks.lockForWork(kind);
    if (!lock) throw new RuntimeUpdatingException(kind);

    try {
      const session = new GuardedSession(
        kind,
        await openSession(),
        this.locks,
        lock,
        (ended) => this.sessions.delete(ended),
      );
      this.sessions.add(session);
      return session;
    } catch (error) {
      lock.release();
      throw error;
    }
  }

  /**
   * Вызывайте под `lockForUpdate()`: тогда работающих среди них нет. Свободная
   * сессия держит старую версию CLI, а обновление может удалить её файлы.
   */
  public async closeIdle(kind: RuntimeKind): Promise<void> {
    const idle = [...this.sessions].filter((session) => session.kind === kind);
    await Promise.allSettled(idle.map((session) => session.closeForUpdate()));
  }
}
