import { Injectable } from '@nestjs/common';

import type { NewDeviceDto } from '@murr/contracts/server/identity';

import type { AccountId, SessionId } from '../../../../shared/kernel/index.js';
import { toNewDeviceDto } from '../mappers/index.js';
import { SessionRepository } from '../ports/index.js';
import { ActiveSessions } from '../services/index.js';

@Injectable()
export class FindNewDevicesUseCase {
  constructor(
    private readonly sessions: SessionRepository,
    private readonly activeSessions: ActiveSessions,
  ) {}

  /** И тех, что уже вышли: чужой мог успеть и войти, и выйти. */
  public async execute(
    accountId: AccountId,
    sessionId: SessionId,
  ): Promise<NewDeviceDto[]> {
    const own = await this.activeSessions.get(accountId, sessionId);
    const later = await this.sessions.findLaterThan(
      accountId,
      own.newDevicesSeenAt,
    );
    return later
      .filter((other) => own.shouldAskAbout(other))
      .map(toNewDeviceDto);
  }
}
