import { Injectable } from '@nestjs/common';

import { agentSchema } from '@murr/contracts/server/agents';

import { Database } from '../../../../../shared/database/index.js';
import { AccountId } from '../../../../../shared/kernel/index.js';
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

  public override async add(deletion: AgentDeletion): Promise<void> {
    const { agentId, ownerId, folders } = deletion;
    await this.database.writer.orm.agents.DeletedAgent.create({
      id: agentId.value,
      ownerId: ownerId.value,
      folders: [...folders],
    });
  }

  public override async findByOwner(
    ownerId: AccountId,
  ): Promise<AgentDeletion[]> {
    const rows = await this.database.reader.orm.agents.DeletedAgent.where({
      ownerId: ownerId.value,
    }).all();

    return rows.map(({ id, folders }) => ({
      agentId: new AgentId(id),
      ownerId,
      folders: agentSchema.shape.folders.parse(folders),
    }));
  }

  public override async has(agentId: AgentId): Promise<boolean> {
    const { DeletedAgent } = this.database.reader.orm.agents;
    return !!(await DeletedAgent.where({ id: agentId.value }).first());
  }

  public override async findConfirmed(
    machineId: MachineId,
  ): Promise<AgentId[]> {
    const { DeletionConfirmation } = this.database.reader.orm.agents;
    const rows = await DeletionConfirmation.where({
      machineId: machineId.value,
    }).all();

    return rows.map(({ agentId }) => new AgentId(agentId));
  }

  public override async confirm(
    agentId: AgentId,
    machineId: MachineId,
  ): Promise<void> {
    const { DeletedAgent, DeletionConfirmation } =
      this.database.writer.orm.agents;
    const agent = await DeletedAgent.where({ id: agentId.value }).first();
    if (!agent) return;

    const confirmation = { agentId: agentId.value, machineId: machineId.value };
    await DeletionConfirmation.upsert({
      create: confirmation,
      update: confirmation,
    });
  }
}
