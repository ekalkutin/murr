import { Injectable } from '@nestjs/common';

import type { AccountDto, SignInDto } from '@murr/contracts/server/identity';

import { Email } from '../../domain/value-objects/index.js';
import { InvalidCredentials } from '../exceptions/index.js';
import { toAccountDto } from '../mappers/index.js';
import { AccountRepository, PasswordHasher } from '../ports/index.js';

@Injectable()
export class SignInUseCase {
  constructor(
    private readonly accounts: AccountRepository,
    private readonly passwords: PasswordHasher,
  ) {}

  public async execute(dto: SignInDto): Promise<AccountDto> {
    const { email, password } = dto;

    const account = await this.accounts.findByEmail(new Email(email));
    if (!account) throw new InvalidCredentials();

    const matches = await this.passwords.verify(password, account.passwordHash);
    if (!matches) throw new InvalidCredentials();

    return toAccountDto(account);
  }
}
