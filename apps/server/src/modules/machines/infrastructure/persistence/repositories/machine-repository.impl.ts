import { Injectable } from '@nestjs/common';

import {
  Database,
  restoreAggregate,
} from '../../../../../shared/database/index.js';
import type { AccountId } from '../../../../../shared/kernel/index.js';
import {
  MachineRepository,
  type MachineReport,
} from '../../../application/ports/index.js';
import { Machine } from '../../../domain/entities/index.js';
import type {
  MachineId,
  MachinePublicKey,
} from '../../../domain/value-objects/index.js';

@Injectable()
export class MachineRepositoryImpl extends MachineRepository {
  constructor(private readonly database: Database) {
    super();
  }

  public override async save(machine: Machine): Promise<void> {
    const { id, ownerId, name, publicKey } = machine;
    const values = {
      ownerId: ownerId.value,
      name,
      publicKey: publicKey.value,
    };

    await this.database.writer.orm.machines.Machine.upsert({
      create: { id: id.value, ...values },
      update: values,
    });
  }

  public override async markSeen(
    id: MachineId,
    seenAt: Date,
  ): Promise<boolean> {
    const row = await this.database.writer.orm.machines.Machine.where({
      id: id.value,
    }).updateFirst({ lastSeenAt: seenAt });

    return row !== null;
  }

  public override async saveReport(
    id: MachineId,
    report: MachineReport,
  ): Promise<boolean> {
    const row = await this.database.writer.orm.machines.Machine.where({
      id: id.value,
    }).updateFirst({ ...report, updateReportedAt: new Date() });

    return row !== null;
  }

  public override async delete(id: MachineId): Promise<void> {
    await this.database.writer.orm.machines.Machine.where({
      id: id.value,
    }).deleteFirst();
  }

  public override async findById(id: MachineId): Promise<Machine | null> {
    const row = await this.database.reader.orm.machines.Machine.where({
      id: id.value,
    }).first();

    return row ? restoreAggregate(() => Machine.reconstitute(row)) : null;
  }

  public override async findByPublicKey(
    publicKey: MachinePublicKey,
  ): Promise<Machine | null> {
    const row = await this.database.reader.orm.machines.Machine.where({
      publicKey: publicKey.value,
    }).first();

    return row ? restoreAggregate(() => Machine.reconstitute(row)) : null;
  }

  public override async findByOwner(ownerId: AccountId): Promise<Machine[]> {
    const rows = await this.database.reader.orm.machines.Machine.where({
      ownerId: ownerId.value,
    })
      .orderBy((machine) => machine.id.asc())
      .all();

    return rows.map((row) => restoreAggregate(() => Machine.reconstitute(row)));
  }
}
