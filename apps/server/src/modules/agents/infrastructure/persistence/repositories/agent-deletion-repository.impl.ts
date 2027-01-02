import { Injectable } from '@nestjs/common';

import { Database } from '../../../../../shared/database/index.js';
import type { MachineId } from '../../../../machines/index.js';
import { AgentDeletionRepository } from '../../../application/ports/index.js';
import { AgentId } from '../../../domain/value-objects/index.js';

@Injectable()
export class AgentDeletionRepositoryImpl extends AgentDeletionRepository {
  constructor(private readonly database: Database) {
    super();
  }

  public override async add(
    agentId: AgentId,
    machineIds: MachineId[],
  ): Promise<void> {
    for (const machineId of machineIds)
      await this.database.writer.orm.agents.AgentDeletion.create({
        agentId: agentId.value,
        machineId: machineId.value,
      });
  }

  public override async findByMachine(
    machineId: MachineId,
  ): Promise<AgentId[]> {
    const rows = await this.database.reader.orm.agents.AgentDeletion.where({
      machineId: machineId.value,
    }).all();

    return rows.map(({ agentId }) => new AgentId(agentId));
  }

  public override async remove(
    agentId: AgentId,
    machineId: MachineId,
  ): Promise<void> {
    await this.database.writer.orm.agents.AgentDeletion.where({
      agentId: agentId.value,
      machineId: machineId.value,
    }).deleteFirst();
  }
}
