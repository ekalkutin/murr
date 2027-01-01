import { Injectable } from '@nestjs/common';

import { Database } from '../../../../../shared/database/index.js';
import { PairingCodeRepository } from '../../../application/ports/index.js';
import { PairingCode } from '../../../domain/entities/index.js';

@Injectable()
export class PairingCodeRepositoryImpl extends PairingCodeRepository {
  constructor(private readonly database: Database) {
    super();
  }

  public override async save(code: PairingCode): Promise<void> {
    const { value, workspaceId, ownerId, expiresAt } = code;

    await this.database.writer.orm.machines.PairingCode.create({
      value,
      workspaceId: workspaceId.value,
      ownerId: ownerId.value,
      expiresAt,
    });
  }

  public override async take(value: string): Promise<PairingCode | null> {
    const row = await this.database.writer.orm.machines.PairingCode.where({
      value,
    }).deleteFirst();

    return row ? PairingCode.reconstitute(row) : null;
  }

  public override async deleteExpired(): Promise<void> {
    await this.database.writer.orm.machines.PairingCode.where((code) =>
      code.expiresAt.lte(new Date()),
    ).deleteAndCount();
  }
}
