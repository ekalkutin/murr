import { Injectable } from '@nestjs/common';

import {
  UnitOfWork,
  type AccountId,
  type SessionId,
} from '../../../../shared/kernel/index.js';
import { NewDeviceNotFound } from '../exceptions/index.js';
import { SessionRepository } from '../ports/index.js';
import { ActiveSessions } from '../services/index.js';

@Injectable()
export class ConfirmNewDeviceUseCase {
  constructor(
    private readonly sessions: SessionRepository,
    private readonly activeSessions: ActiveSessions,
    private readonly unitOfWork: UnitOfWork,
  ) {}

  /** Остальные устройства ответят сами: подтвердить мог и чужой. */
  public async execute(
    accountId: AccountId,
    sessionId: SessionId,
    newSessionId: SessionId,
  ): Promise<void> {
    const own = await this.activeSessions.get(accountId, sessionId);
    const other = await this.sessions.findById(newSessionId);
    if (!other || !own.shouldAskAbout(other)) throw new NewDeviceNotFound();

    await this.unitOfWork.run(() =>
      this.sessions.confirmNewDevices(own.id, other.createdAt),
    );
  }
}
