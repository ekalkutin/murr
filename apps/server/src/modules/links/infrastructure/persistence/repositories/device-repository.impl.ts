import { Injectable } from '@nestjs/common';

import {
  Database,
  restoreAggregate,
} from '../../../../../shared/database/index.js';
import type {
  AccountId,
  SessionId,
} from '../../../../../shared/kernel/index.js';
import { DeviceRepository } from '../../../application/ports/index.js';
import { Device } from '../../../domain/entities/index.js';

@Injectable()
export class DeviceRepositoryImpl extends DeviceRepository {
  constructor(private readonly database: Database) {
    super();
  }

  public override async lockByOwner(ownerId: AccountId): Promise<void> {
    const { writer } = this.database;
    await writer.execute(
      writer.raw
        .sql`SELECT pg_advisory_xact_lock(hashtextextended(${`devices:${ownerId.value}`}, 0))`
        .affectedCount()
        .build(),
    );
  }

  public override async save(device: Device): Promise<void> {
    const values = {
      ownerId: device.ownerId.value,
      publicKey: device.publicKey.value,
      sessionId: device.sessionId?.value ?? null,
      seenAt: device.seenAt,
      revokedAt: device.revokedAt,
    };

    await this.database.writer.orm.links.Device.upsert({
      create: { id: device.id, ...values },
      update: values,
    });
  }

  public override async findById(id: string): Promise<Device | null> {
    const row = await this.database.reader.orm.links.Device.where({
      id,
    }).first();

    return row ? restoreAggregate(() => Device.reconstitute(row)) : null;
  }

  public override async findActive(ownerId: AccountId): Promise<Device[]> {
    const rows = await this.database.reader.orm.links.Device.where({
      ownerId: ownerId.value,
      revokedAt: null,
    })
      .orderBy((device) => device.seenAt.desc())
      .all();

    return rows.map((row) => restoreAggregate(() => Device.reconstitute(row)));
  }

  public override async findRevokedIds(ownerId: AccountId): Promise<string[]> {
    const rows = await this.database.reader.orm.links.Device.where({
      ownerId: ownerId.value,
    })
      .where((device) => device.revokedAt.isNotNull())
      .orderBy((device) => device.revokedAt.desc())
      .select('id')
      .all();

    return rows.map(({ id }) => id);
  }

  public override async revokeAll(ownerId: AccountId): Promise<void> {
    await this.database.writer.orm.links.Device.where({
      ownerId: ownerId.value,
      revokedAt: null,
    }).updateAndCount({ revokedAt: new Date() });
  }

  public override async revokeBySession(sessionId: SessionId): Promise<void> {
    await this.database.writer.orm.links.Device.where({
      sessionId: sessionId.value,
      revokedAt: null,
    }).updateAndCount({ revokedAt: new Date() });
  }

  public override async delete(ids: readonly string[]): Promise<void> {
    await this.database.writer.orm.links.Device.where((device) =>
      device.id.in([...ids]),
    ).deleteAndCount();
  }
}
