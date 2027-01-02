import { Injectable } from '@nestjs/common';

import type { SignUpDto } from '@murr/contracts/server/identity';

import { UnitOfWork } from '../../../../shared/kernel/index.js';
import { Account } from '../../domain/entities/index.js';
import { Email, type ClientName } from '../../domain/value-objects/index.js';
import { EmailAlreadyTaken } from '../exceptions/index.js';
import { toAccountDto } from '../mappers/index.js';
import { AccountRepository, PasswordHasher } from '../ports/index.js';
import { SessionStarter } from '../services/index.js';

import type { SignedIn } from './sign-in.use-case.js';

@Injectable()
export class SignUpUseCase {
  constructor(
    private readonly accounts: AccountRepository,
    private readonly passwords: PasswordHasher,
    private readonly sessions: SessionStarter,
    private readonly unitOfWork: UnitOfWork,
  ) {}

  public async execute(dto: SignUpDto, client: ClientName): Promise<SignedIn> {
    const { password } = dto;
    const email = new Email(dto.email);

    const existing = await this.accounts.findByEmail(email);
    if (existing) throw new EmailAlreadyTaken();

    const passwordHash = await this.passwords.hash(password);
    const account = Account.create({ email, passwordHash });
    const session = await this.unitOfWork.run(async () => {
      await this.accounts.save(account);
      return this.sessions.start({
        accountId: account.id,
        client,
        isNewDevice: false,
      });
    });

    return { account: toAccountDto(account), sessionId: session.id };
  }
}
