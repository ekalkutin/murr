import { Injectable } from '@nestjs/common';

import {
  Database,
  restoreAggregate,
} from '../../../../../shared/database/index.js';
import type { AccountId } from '../../../../../shared/kernel/index.js';
import { AccountRepository } from '../../../application/ports/index.js';
import { Account } from '../../../domain/entities/index.js';
import type { Email } from '../../../domain/value-objects/index.js';

@Injectable()
export class AccountRepositoryImpl extends AccountRepository {
  constructor(private readonly database: Database) {
    super();
  }

  public override async save(account: Account): Promise<void> {
    const { id, email, passwordHash } = account;
    const values = { email: email.value, passwordHash };

    await this.database.writer.orm.identity.Account.upsert({
      create: { id: id.value, ...values },
      update: values,
    });
  }

  public override async endSessionsBefore(
    id: AccountId,
    time: Date,
  ): Promise<void> {
    await this.database.writer.orm.identity.Account.where({
      id: id.value,
    }).updateFirst({ sessionsValidFrom: time });
  }

  public override async findById(id: AccountId): Promise<Account | null> {
    const row = await this.database.reader.orm.identity.Account.where({
      id: id.value,
    }).first();

    return row ? restoreAggregate(() => Account.reconstitute(row)) : null;
  }

  public override async findByEmail(email: Email): Promise<Account | null> {
    const row = await this.database.reader.orm.identity.Account.where({
      email: email.value,
    }).first();

    return row ? restoreAggregate(() => Account.reconstitute(row)) : null;
  }
}
