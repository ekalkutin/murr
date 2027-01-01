import { Injectable } from '@nestjs/common';

import type { AccountDto, SignUpDto } from '@murr/contracts/server/identity';

import { UnitOfWork } from '../../../../shared/kernel/index.js';
import { Account } from '../../domain/entities/index.js';
import { Email } from '../../domain/value-objects/index.js';
import { EmailAlreadyTaken } from '../exceptions/index.js';
import { toAccountDto } from '../mappers/index.js';
import { AccountRepository, PasswordHasher } from '../ports/index.js';

@Injectable()
export class SignUpUseCase {
  constructor(
    private readonly accounts: AccountRepository,
    private readonly passwords: PasswordHasher,
    private readonly unitOfWork: UnitOfWork,
  ) {}

  public async execute(dto: SignUpDto): Promise<AccountDto> {
    const { password } = dto;
    const email = new Email(dto.email);

    const existing = await this.accounts.findByEmail(email);
    if (existing) throw new EmailAlreadyTaken();

    const passwordHash = await this.passwords.hash(password);
    const account = Account.create({ email, passwordHash });
    await this.unitOfWork.run(() => this.accounts.save(account));

    return toAccountDto(account);
  }
}
