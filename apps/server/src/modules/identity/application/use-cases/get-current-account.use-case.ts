import { Injectable } from '@nestjs/common';

import type { AccountDto } from '@murr/contracts/server/identity';

import type { AccountId } from '../../../../shared/kernel/index.js';
import { Unauthenticated } from '../exceptions/index.js';
import { toAccountDto } from '../mappers/index.js';
import { AccountRepository } from '../ports/index.js';

@Injectable()
export class GetCurrentAccountUseCase {
  constructor(private readonly accounts: AccountRepository) {}

  public async execute(id: AccountId): Promise<AccountDto> {
    const account = await this.accounts.findById(id);
    if (!account) throw new Unauthenticated();

    return toAccountDto(account);
  }
}
