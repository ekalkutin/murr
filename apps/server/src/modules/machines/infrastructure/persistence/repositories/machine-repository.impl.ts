import { Injectable } from '@nestjs/common';

import { Database } from '../../../../../shared/database/index.js';
import type {
  AccountId,
  WorkspaceId,
} from '../../../../../shared/kernel/index.js';
import { MachineRepository } from '../../../application/ports/index.js';
import { Machine } from '../../../domain/entities/index.js';
import type { MachineId } from '../../../domain/value-objects/index.js';

@Injectable()
export class MachineRepositoryImpl extends MachineRepository {
  constructor(private readonly database: Database) {
    super();
  }

  public override async save(machine: Machine): Promise<void> {
    const { id, workspaceId, ownerId, name, publicKey } = machine;
    const values = {
      workspaceId: workspaceId.value,
      ownerId: ownerId.value,
      name,
      publicKey: publicKey.value,
    };

    await this.database.writer.orm.machines.Machine.upsert({
      create: { id: id.value, ...values },
      update: values,
    });
  }

  public override async markSeen(id: MachineId, seenAt: Date): Promise<void> {
    await this.database.writer.orm.machines.Machine.where({
      id: id.value,
    }).updateFirst({ lastSeenAt: seenAt });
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

    return row ? Machine.reconstitute(row) : null;
  }

  public override async findByOwner(
    ownerId: AccountId,
    workspaceId: WorkspaceId,
  ): Promise<Machine[]> {
    const rows = await this.database.reader.orm.machines.Machine.where({
      ownerId: ownerId.value,
      workspaceId: workspaceId.value,
    })
      .orderBy((machine) => machine.id.asc())
      .all();

    return rows.map((row) => Machine.reconstitute(row));
  }
}
