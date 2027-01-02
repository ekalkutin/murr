import { Injectable } from '@nestjs/common';

import type { AccountId, SessionId } from '../../../../shared/kernel/index.js';
import { NewDeviceNotFound } from '../exceptions/index.js';
import { AccountRepository, SessionRepository } from '../ports/index.js';
import {
  ActiveSessions,
  SessionEndings,
  SessionStarter,
} from '../services/index.js';

@Injectable()
export class DisownNewDeviceUseCase {
  constructor(
    private readonly accounts: AccountRepository,
    private readonly sessions: SessionRepository,
    private readonly activeSessions: ActiveSessions,
    private readonly starter: SessionStarter,
    private readonly endings: SessionEndings,
  ) {}

  /**
   * Заканчивает все входы и начинает новый для того, кто нажал. Вошедший позже не
   * может так выгнать тех, кто вошёл раньше.
   */
  public async execute(
    accountId: AccountId,
    sessionId: SessionId,
    newSessionId: SessionId,
  ): Promise<SessionId> {
    return this.endings.run({ accountId, sessionId: null }, async () => {
      // Пока ждали, этот вход могли закончить с другого устройства.
      await this.sessions.lockByAccount(accountId);
      const own = await this.activeSessions.get(accountId, sessionId);
      const other = await this.sessions.findById(newSessionId);
      if (!other || !own.shouldAskAbout(other)) throw new NewDeviceNotFound();

      const now = new Date();
      await this.accounts.endSessionsBefore(accountId, now);
      const started = await this.starter.start({
        accountId,
        client: own.client,
        isNewDevice: false,
        startedAt: now,
      });
      return started.id;
    });
  }
}
