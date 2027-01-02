import { Injectable } from '@nestjs/common';

import { UnitOfWork } from '../../../../shared/kernel/index.js';
import { SessionRepository } from '../ports/index.js';

import { EndSessionUseCase } from './end-session.use-case.js';

@Injectable()
export class EndExpiredSessionsUseCase {
  constructor(
    private readonly sessions: SessionRepository,
    private readonly endSession: EndSessionUseCase,
    private readonly unitOfWork: UnitOfWork,
  ) {}

  public async execute(): Promise<void> {
    for (const { id, accountId } of await this.sessions.findExpired()) {
      await this.endSession.execute(accountId, id);
      await this.unitOfWork.run(() => this.sessions.delete(id));
    }
  }
}
