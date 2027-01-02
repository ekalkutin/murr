import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type { Env } from '../../../../env.js';
import type { AccountId } from '../../../../shared/kernel/index.js';
import { Session } from '../../domain/entities/index.js';
import type { ClientName } from '../../domain/value-objects/index.js';
import { SessionRepository } from '../ports/index.js';

type Props = Readonly<{
  accountId: AccountId;
  client: ClientName;
  isNewDevice: boolean;
  startedAt?: Date;
}>;

@Injectable()
export class SessionStarter {
  constructor(
    private readonly sessions: SessionRepository,
    private readonly config: ConfigService<Env, true>,
  ) {}

  public async start(props: Props): Promise<Session> {
    const { startedAt = new Date() } = props;
    const session = Session.start({
      ...props,
      startedAt,
      expiresAt: this.expiresAt(startedAt),
    });
    await this.sessions.add(session);
    return session;
  }

  public expiresAt(from: Date = new Date()): Date {
    const seconds = this.config.get('JWT_EXPIRES_IN', { infer: true });
    return new Date(from.getTime() + seconds * 1000);
  }
}
