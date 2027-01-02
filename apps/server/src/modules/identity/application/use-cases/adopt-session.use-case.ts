import { Injectable } from '@nestjs/common';

import {
  UnitOfWork,
  type AccountId,
  type SessionId,
} from '../../../../shared/kernel/index.js';
import { Session } from '../../domain/entities/index.js';
import type { ClientName } from '../../domain/value-objects/index.js';
import { Unauthenticated } from '../exceptions/index.js';
import { AccountRepository, SessionRepository } from '../ports/index.js';

import { CheckSessionUseCase } from './check-session.use-case.js';

type Props = Readonly<{
  id: SessionId;
  accountId: AccountId;
  client: ClientName;
  startedAt: Date;
  expiresAt: Date;
}>;

/** Записывает вход, который начался, когда сервер их ещё не хранил. */
@Injectable()
export class AdoptSessionUseCase {
  constructor(
    private readonly accounts: AccountRepository,
    private readonly sessions: SessionRepository,
    private readonly checkSession: CheckSessionUseCase,
    private readonly unitOfWork: UnitOfWork,
  ) {}

  public async execute(props: Props): Promise<Session> {
    if (!(await this.accounts.findById(props.accountId)))
      throw new Unauthenticated();

    await this.unitOfWork.run(() =>
      this.sessions.add(Session.start({ ...props, isNewDevice: false })),
    );
    return this.checkSession.execute(props.accountId, props.id);
  }
}
