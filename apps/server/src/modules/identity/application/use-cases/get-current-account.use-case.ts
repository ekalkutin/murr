import { Injectable } from '@nestjs/common';

import type { AccountId } from '../../../../shared/kernel/index.js';
import type { Account } from '../../domain/entities/index.js';
import { Unauthenticated } from '../exceptions/index.js';
import { AccountRepository } from '../ports/index.js';

@Injectable()
export class GetCurrentAccountUseCase {
  constructor(private readonly accounts: AccountRepository) {}

  public async execute(id: AccountId): Promise<Account> {
    const account = await this.accounts.findById(id);
    if (!account) throw new Unauthenticated();

    return account;
  }
}
