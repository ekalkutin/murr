import { Injectable } from '@nestjs/common';

import { UnitOfWork } from '../../../../shared/kernel/index.js';
import type { Session } from '../../domain/entities/index.js';
import { SessionRepository } from '../ports/index.js';
import { SessionStarter } from '../services/index.js';

@Injectable()
export class TouchSessionUseCase {
  constructor(
    private readonly sessions: SessionRepository,
    private readonly starter: SessionStarter,
    private readonly unitOfWork: UnitOfWork,
  ) {}

  /** Запоминает, что устройством пользуются, и при `extend` продлевает вход. */
  public async execute(
    session: Session,
    options: Readonly<{ extend: boolean }>,
  ): Promise<void> {
    if (!options.extend && !session.isSeenLongAgo) return;

    await this.unitOfWork.run(async () => {
      await this.sessions.markSeen(session.id, new Date());
      if (options.extend)
        await this.sessions.extend(session.id, this.starter.expiresAt());
    });
  }
}
