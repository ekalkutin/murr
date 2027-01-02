import { Injectable } from '@nestjs/common';

import type { AccountId, SessionId } from '../../../../shared/kernel/index.js';
import { ActiveSessions } from '../services/index.js';

@Injectable()
export class CheckSessionUseCase {
  constructor(private readonly sessions: ActiveSessions) {}

  /** Бросает исключение, если вход уже не действует. */
  public async execute(
    accountId: AccountId,
    sessionId: SessionId,
  ): Promise<void> {
    await this.sessions.get(accountId, sessionId);
  }
}
