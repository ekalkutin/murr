import { Injectable } from '@nestjs/common';

import { agentSchema } from '@murr/contracts/server/agents';

import { Database } from '../../../../../shared/database/index.js';
import type { MachineId } from '../../../../machines/index.js';
import {
  AgentDeletionRepository,
  type AgentDeletion,
} from '../../../application/ports/index.js';
import { AgentId } from '../../../domain/value-objects/index.js';

@Injectable()
export class AgentDeletionRepositoryImpl extends AgentDeletionRepository {
  constructor(private readonly database: Database) {
    super();
  }

  public override async add(
    { agentId, folders }: AgentDeletion,
    machineIds: MachineId[],
  ): Promise<void> {
    for (const machineId of machineIds)
      await this.database.writer.orm.agents.AgentDeletion.create({
        agentId: agentId.value,
        machineId: machineId.value,
        folders: [...folders],
      });
  }

  public override async findByMachine(
    machineId: MachineId,
  ): Promise<AgentDeletion[]> {
    const rows = await this.database.reader.orm.agents.AgentDeletion.where({
      machineId: machineId.value,
    }).all();

    return rows.map(({ agentId, folders }) => ({
      agentId: new AgentId(agentId),
      folders: agentSchema.shape.folders.parse(folders),
    }));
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
