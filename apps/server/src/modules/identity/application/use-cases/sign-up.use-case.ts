import { Injectable } from '@nestjs/common';

import { UnitOfWork } from '../../../../shared/kernel/index.js';
import { Account } from '../../domain/entities/index.js';
import { EmailAlreadyTaken } from '../exceptions/index.js';
import { AccountRepository, PasswordHasher } from '../ports/index.js';

export interface SignUpCommand {
  readonly email: string;
  readonly password: string;
}

@Injectable()
export class SignUpUseCase {
  constructor(
    private readonly accounts: AccountRepository,
    private readonly passwords: PasswordHasher,
    private readonly unitOfWork: UnitOfWork,
  ) {}

  public async execute(command: SignUpCommand): Promise<Account> {
    const { email, password } = command;

    const existing = await this.accounts.findByEmail(email);
    if (existing) throw new EmailAlreadyTaken();

    const passwordHash = await this.passwords.hash(password);
    const account = Account.create({ email, passwordHash });
    await this.unitOfWork.run(() => this.accounts.add(account));

    return account;
  }
}
