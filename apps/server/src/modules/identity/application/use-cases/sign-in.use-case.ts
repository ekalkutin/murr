import { Injectable } from '@nestjs/common';

import type { Account } from '../../domain/entities/index.js';
import { InvalidCredentials } from '../exceptions/index.js';
import { AccountRepository, PasswordHasher } from '../ports/index.js';

export interface SignInCommand {
  readonly email: string;
  readonly password: string;
}

@Injectable()
export class SignInUseCase {
  constructor(
    private readonly accounts: AccountRepository,
    private readonly passwords: PasswordHasher,
  ) {}

  public async execute(command: SignInCommand): Promise<Account> {
    const { email, password } = command;

    const account = await this.accounts.findByEmail(email);
    if (!account) throw new InvalidCredentials();

    const matches = await this.passwords.verify(password, account.passwordHash);
    if (!matches) throw new InvalidCredentials();

    return account;
  }
}
