import { Injectable } from '@nestjs/common';

import {
  Database,
  restoreAggregate,
} from '../../../../../shared/database/index.js';
import { PairingCodeRepository } from '../../../application/ports/index.js';
import { PairingCode } from '../../../domain/entities/index.js';

@Injectable()
export class PairingCodeRepositoryImpl extends PairingCodeRepository {
  constructor(private readonly database: Database) {
    super();
  }

  public override async save(code: PairingCode): Promise<void> {
    const { value, ownerId, expiresAt } = code;

    await this.database.writer.orm.machines.PairingCode.create({
      value,
      ownerId: ownerId.value,
      expiresAt,
    });
  }

  public override async take(value: string): Promise<PairingCode | null> {
    const row = await this.database.writer.orm.machines.PairingCode.where({
      value,
    }).deleteFirst();

    return row ? restoreAggregate(() => PairingCode.reconstitute(row)) : null;
  }

  public override async deleteExpired(): Promise<void> {
    await this.database.writer.orm.machines.PairingCode.where((code) =>
      code.expiresAt.lte(new Date()),
    ).deleteAndCount();
  }
}
