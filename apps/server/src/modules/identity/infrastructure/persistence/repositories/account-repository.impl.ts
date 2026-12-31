import { Injectable } from '@nestjs/common';

import { Database } from '../../../../../shared/database/index.js';
import type { AccountId } from '../../../../../shared/kernel/index.js';
import { AccountRepository } from '../../../application/ports/index.js';
import { Account } from '../../../domain/entities/index.js';

@Injectable()
export class AccountRepositoryImpl extends AccountRepository {
  constructor(private readonly database: Database) {
    super();
  }

  public override async add(account: Account): Promise<void> {
    await this.database.writer.orm.identity.Account.create({
      id: account.id.value,
      email: account.email,
      passwordHash: account.passwordHash,
    });
  }

  public override async findById(id: AccountId): Promise<Account | null> {
    const row = await this.database.reader.orm.identity.Account.where({
      id: id.value,
    }).first();

    return row ? Account.reconstitute(row) : null;
  }

  public override async findByEmail(email: string): Promise<Account | null> {
    const row = await this.database.reader.orm.identity.Account.where({
      email,
    }).first();

    return row ? Account.reconstitute(row) : null;
  }
}
