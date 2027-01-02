import { Injectable } from '@nestjs/common';

import {
  Database,
  restoreAggregate,
} from '../../../../../shared/database/index.js';
import type { AccountId } from '../../../../../shared/kernel/index.js';
import { AgentRepository } from '../../../application/ports/index.js';
import { Agent } from '../../../domain/entities/index.js';
import type {
  AgentId,
  AgentName,
} from '../../../domain/value-objects/index.js';

@Injectable()
export class AgentRepositoryImpl extends AgentRepository {
  constructor(private readonly database: Database) {
    super();
  }

  public override async save(agent: Agent): Promise<void> {
    const { id, ownerId, name, description, instructions } = agent;
    const values = {
      ownerId: ownerId.value,
      name: name.value,
      nameKey: name.key,
      description,
      instructions,
      avatar: agent.avatar,
      runtimeId: agent.runtimeId?.value ?? null,
    };

    await this.database.writer.orm.agents.Agent.upsert({
      create: { id: id.value, ...values },
      update: values,
    });
  }

  public override async delete(id: AgentId): Promise<void> {
    await this.database.writer.orm.agents.Agent.where({
      id: id.value,
    }).deleteFirst();
  }

  public override async findById(id: AgentId): Promise<Agent | null> {
    const row = await this.database.reader.orm.agents.Agent.where({
      id: id.value,
    }).first();

    return row ? restoreAggregate(() => Agent.reconstitute(row)) : null;
  }

  public override async findByName(
    ownerId: AccountId,
    name: AgentName,
  ): Promise<Agent | null> {
    const row = await this.database.reader.orm.agents.Agent.where({
      ownerId: ownerId.value,
      nameKey: name.key,
    }).first();

    return row ? restoreAggregate(() => Agent.reconstitute(row)) : null;
  }

  public override async findByOwner(ownerId: AccountId): Promise<Agent[]> {
    const rows = await this.database.reader.orm.agents.Agent.where({
      ownerId: ownerId.value,
    })
      .orderBy((agent) => agent.id.asc())
      .all();

    return rows.map((row) => restoreAggregate(() => Agent.reconstitute(row)));
  }
}
