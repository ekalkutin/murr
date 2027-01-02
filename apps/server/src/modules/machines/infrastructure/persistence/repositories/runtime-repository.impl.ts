import { Injectable } from '@nestjs/common';

import {
  Database,
  restoreAggregate,
} from '../../../../../shared/database/index.js';
import type { RuntimeId } from '../../../../../shared/kernel/index.js';
import { RuntimeRepository } from '../../../application/ports/index.js';
import { Runtime } from '../../../domain/entities/index.js';
import type { MachineId } from '../../../domain/value-objects/index.js';

@Injectable()
export class RuntimeRepositoryImpl extends RuntimeRepository {
  constructor(private readonly database: Database) {
    super();
  }

  public override async lockByMachine(id: MachineId): Promise<void> {
    const { writer } = this.database;
    await writer.execute(
      writer.raw
        .sql`SELECT pg_advisory_xact_lock(hashtextextended(${`runtimes:${id.value}`}, 0))`
        .affectedCount()
        .build(),
    );
  }

  public override async save(runtime: Runtime): Promise<void> {
    const {
      id,
      machineId,
      kind,
      status,
      version,
      availableVersion,
      updateStatus,
      updateReportedAt,
    } = runtime;

    await this.database.writer.orm.machines.Runtime.upsert({
      create: {
        id: id.value,
        machineId: machineId.value,
        kind,
        status,
        version,
        availableVersion,
        updateStatus,
        updateReportedAt,
      },
      update: {
        status,
        version,
        availableVersion,
        updateStatus,
        updateReportedAt,
      },
    });
  }

  public override async findById(id: RuntimeId): Promise<Runtime | null> {
    const row = await this.database.reader.orm.machines.Runtime.where({
      id: id.value,
    }).first();

    return row ? restoreAggregate(() => Runtime.reconstitute(row)) : null;
  }

  public override async findByMachines(ids: MachineId[]): Promise<Runtime[]> {
    const rows = await this.database.reader.orm.machines.Runtime.where(
      (runtime) => runtime.machineId.in(ids.map(({ value }) => value)),
    )
      .orderBy((runtime) => runtime.kind.asc())
      .all();

    return rows.map((row) => restoreAggregate(() => Runtime.reconstitute(row)));
  }
}
