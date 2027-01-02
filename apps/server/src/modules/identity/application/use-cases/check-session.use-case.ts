import { Injectable } from '@nestjs/common';

import type { AccountId, SessionId } from '../../../../shared/kernel/index.js';
import type { Session } from '../../domain/entities/index.js';
import { SessionEnded, Unauthenticated } from '../exceptions/index.js';
import { AccountRepository, SessionRepository } from '../ports/index.js';

/** Возвращает вход, если он ещё действует. */
@Injectable()
export class CheckSessionUseCase {
  constructor(
    private readonly accounts: AccountRepository,
    private readonly sessions: SessionRepository,
  ) {}

  public async execute(
    accountId: AccountId,
    sessionId: SessionId,
  ): Promise<Session> {
    const [account, session] = await Promise.all([
      this.accounts.findById(accountId),
      this.sessions.findById(sessionId),
    ]);
    if (!account || !session?.accountId.equals(accountId))
      throw new Unauthenticated();
    if (session.endedAt || !account.accepts(session.createdAt))
      throw new SessionEnded();
    if (session.isOver) throw new Unauthenticated();

    return session;
  }
}
