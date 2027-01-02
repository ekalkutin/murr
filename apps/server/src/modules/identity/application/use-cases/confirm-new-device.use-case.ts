import { Injectable } from '@nestjs/common';

import {
  UnitOfWork,
  type AccountId,
  type SessionId,
} from '../../../../shared/kernel/index.js';
import { NewDeviceNotFound } from '../exceptions/index.js';
import { SessionRepository } from '../ports/index.js';

import { CheckSessionUseCase } from './check-session.use-case.js';

@Injectable()
export class ConfirmNewDeviceUseCase {
  constructor(
    private readonly sessions: SessionRepository,
    private readonly checkSession: CheckSessionUseCase,
    private readonly unitOfWork: UnitOfWork,
  ) {}

  /** Остальные устройства ответят сами: подтвердить мог и чужой. */
  public async execute(
    accountId: AccountId,
    sessionId: SessionId,
    newSessionId: SessionId,
  ): Promise<void> {
    const own = await this.checkSession.execute(accountId, sessionId);
    const other = await this.sessions.findById(newSessionId);
    if (!other || !own.shouldAskAbout(other)) throw new NewDeviceNotFound();

    await this.unitOfWork.run(() =>
      this.sessions.confirmNewDevices(own.id, other.createdAt),
    );
  }
}
