import { Injectable } from '@nestjs/common';

import type { AccountId, SessionId } from '../../../../shared/kernel/index.js';
import { NewDeviceNotFound } from '../exceptions/index.js';
import { AccountRepository, SessionRepository } from '../ports/index.js';
import { ActiveSessions, SessionEndings } from '../services/index.js';

@Injectable()
export class DisownNewDeviceUseCase {
  constructor(
    private readonly accounts: AccountRepository,
    private readonly sessions: SessionRepository,
    private readonly activeSessions: ActiveSessions,
    private readonly endings: SessionEndings,
  ) {}

  /**
   * Заканчивает все входы, и у того, кто нажал: это мог быть и чужой, а пароль
   * знает владелец.
   */
  public async execute(
    accountId: AccountId,
    sessionId: SessionId,
    newSessionId: SessionId,
  ): Promise<void> {
    await this.endings.run({ accountId, sessionId: null }, async () => {
      // Пока ждали, этот вход могли закончить с другого устройства.
      await this.sessions.lockByAccount(accountId);
      const own = await this.activeSessions.get(accountId, sessionId);
      const other = await this.sessions.findById(newSessionId);
      if (!other || !own.shouldAskAbout(other)) throw new NewDeviceNotFound();

      await this.accounts.endSessionsBefore(accountId, new Date());
    });
  }
}
