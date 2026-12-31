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

  public override async save(account: Account): Promise<void> {
    const { id, email, passwordHash } = account;

    await this.database.writer.orm.identity.Account.upsert({
      create: { id: id.value, email, passwordHash },
      update: { email, passwordHash },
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
