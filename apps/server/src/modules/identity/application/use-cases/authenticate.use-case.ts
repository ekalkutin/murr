import { Injectable } from '@nestjs/common';

import {
  UnitOfWork,
  type AccountId,
  type SessionId,
} from '../../../../shared/kernel/index.js';
import { SessionRepository } from '../ports/index.js';
import { ActiveSessions, SessionStarter } from '../services/index.js';

@Injectable()
export class AuthenticateUseCase {
  constructor(
    private readonly activeSessions: ActiveSessions,
    private readonly sessions: SessionRepository,
    private readonly starter: SessionStarter,
    private readonly unitOfWork: UnitOfWork,
  ) {}

  /** Проверяет вход, запоминает, что им пользуются, и при `extend` продлевает. */
  public async execute(
    accountId: AccountId,
    sessionId: SessionId,
    options: Readonly<{ extend: boolean }>,
  ): Promise<void> {
    const session = await this.activeSessions.get(accountId, sessionId);
    if (!options.extend && !session.isSeenLongAgo) return;

    await this.unitOfWork.run(async () => {
      await this.sessions.markSeen(sessionId, new Date());
      if (options.extend)
        await this.sessions.extend(sessionId, this.starter.expiresAt());
    });
  }
}
