import { Injectable } from '@nestjs/common';

import type { AccountDto, SignInDto } from '@murr/contracts/server/identity';

import {
  UnitOfWork,
  type AccountId,
  type SessionId,
} from '../../../../shared/kernel/index.js';
import type { Account, Session } from '../../domain/entities/index.js';
import { Email, type ClientName } from '../../domain/value-objects/index.js';
import { InvalidCredentials } from '../exceptions/index.js';
import { toAccountDto } from '../mappers/index.js';
import {
  AccountRepository,
  PasswordHasher,
  SessionRepository,
} from '../ports/index.js';
import { SessionStarter, SignInLimits } from '../services/index.js';

import { EndSessionUseCase } from './end-session.use-case.js';

export type SignInClient = Readonly<{
  address: string;
  name: ClientName;
  /** Последний вход в этом браузере, даже если он давно закончился. */
  lastSignIn: Readonly<{
    accountId: AccountId;
    sessionId: SessionId;
    at: Date;
  }> | null;
  /** Ещё действует. Новый вход его заменит. */
  current: Readonly<{ accountId: AccountId; sessionId: SessionId }> | null;
}>;

export type SignedIn = Readonly<{ account: AccountDto; sessionId: SessionId }>;

@Injectable()
export class SignInUseCase {
  constructor(
    private readonly accounts: AccountRepository,
    private readonly passwords: PasswordHasher,
    private readonly limits: SignInLimits,
    private readonly sessions: SessionRepository,
    private readonly starter: SessionStarter,
    private readonly endSession: EndSessionUseCase,
    private readonly unitOfWork: UnitOfWork,
  ) {}

  public async execute(
    dto: SignInDto,
    client: SignInClient,
  ): Promise<SignedIn> {
    const email = new Email(dto.email);
    const account = await this.accounts.findByEmail(email);
    const isKnownBrowser = !!account && isKnown(client, account);

    const cancelAttempt = this.limits.take({
      email,
      address: client.address,
      isKnownBrowser,
    });
    const matches =
      !!account &&
      (await this.passwords.verify(dto.password, account.passwordHash));
    if (!matches) throw new InvalidCredentials();
    cancelAttempt();

    // До нового входа: иначе он спросил бы о прежнем как о чужом.
    if (client.current)
      await this.endSession.execute(
        client.current.accountId,
        client.current.sessionId,
      );
    const session = await this.start(account.id, client);
    return { account: toAccountDto(account), sessionId: session.id };
  }

  private async start(
    accountId: AccountId,
    { name, lastSignIn }: SignInClient,
  ): Promise<Session> {
    return this.unitOfWork.run(async () => {
      await this.sessions.lockByAccount(accountId);
      // Пока ждали, все входы могли закончить.
      const account = await this.accounts.findById(accountId);
      const last = lastSignIn
        ? await this.sessions.findById(lastSignIn.sessionId)
        : null;
      const previous =
        last?.accountId.equals(accountId) && account?.accepts(last.createdAt)
          ? last
          : null;

      return this.starter.start({
        accountId,
        client: name,
        isNewDevice: !previous || (await this.isUnseenSince(previous)),
        newDevicesSeenAt:
          previous?.newDevicesSeenAt ??
          account?.sessionsValidFrom ??
          new Date(0),
      });
    });
  }

  /** Кто вошёл, пока этот браузер был не в аккаунте, о нём ещё не знает. */
  private async isUnseenSince(previous: Session): Promise<boolean> {
    const { accountId, overAt } = previous;
    const later = await this.sessions.findSince(accountId, overAt);
    return later.some((session) => !session.isOver);
  }
}

const isKnown = ({ lastSignIn }: SignInClient, account: Account): boolean =>
  !!lastSignIn?.accountId.equals(account.id) && account.accepts(lastSignIn.at);
