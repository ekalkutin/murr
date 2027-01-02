import { Injectable } from '@nestjs/common';

import type { AccountId, SessionId } from '../../../../shared/kernel/index.js';
import { SessionRepository } from '../ports/index.js';
import { SessionEndings } from '../services/index.js';

@Injectable()
export class EndSessionUseCase {
  constructor(
    private readonly sessions: SessionRepository,
    private readonly endings: SessionEndings,
  ) {}

  public async execute(
    accountId: AccountId,
    sessionId: SessionId,
  ): Promise<void> {
    await this.endings.run({ accountId, sessionId }, () =>
      this.sessions.end(sessionId, new Date()),
    );
  }
}
