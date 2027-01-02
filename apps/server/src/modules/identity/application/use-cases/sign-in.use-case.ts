import { Injectable } from '@nestjs/common';

import type { AccountDto, SignInDto } from '@murr/contracts/server/identity';

import {
  UnitOfWork,
  type AccountId,
  type SessionId,
} from '../../../../shared/kernel/index.js';
import type { Account } from '../../domain/entities/index.js';
import { Email, type ClientName } from '../../domain/value-objects/index.js';
import { InvalidCredentials } from '../exceptions/index.js';
import { toAccountDto } from '../mappers/index.js';
import { AccountRepository, PasswordHasher } from '../ports/index.js';
import { SessionStarter, SignInLimits } from '../services/index.js';

export type SignInClient = Readonly<{
  address: string;
  name: ClientName;
  /** Последний вход в этом браузере, даже если он давно закончился. */
  lastSignIn: Readonly<{ accountId: AccountId; at: Date }> | null;
}>;

export type SignedIn = Readonly<{ account: AccountDto; sessionId: SessionId }>;

@Injectable()
export class SignInUseCase {
  constructor(
    private readonly accounts: AccountRepository,
    private readonly passwords: PasswordHasher,
    private readonly limits: SignInLimits,
    private readonly sessions: SessionStarter,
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

    const session = await this.unitOfWork.run(() =>
      this.sessions.start({
        accountId: account.id,
        client: client.name,
        isNewDevice: !isKnownBrowser,
      }),
    );
    return { account: toAccountDto(account), sessionId: session.id };
  }
}

const isKnown = ({ lastSignIn }: SignInClient, account: Account): boolean =>
  !!lastSignIn?.accountId.equals(account.id) && account.accepts(lastSignIn.at);
