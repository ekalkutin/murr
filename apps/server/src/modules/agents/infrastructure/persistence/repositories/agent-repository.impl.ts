import { Injectable } from '@nestjs/common';

import { AvatarKind } from '@murr/contracts/server/agents';

import {
  Database,
  restoreAggregate,
} from '../../../../../shared/database/index.js';
import type {
  AccountId,
  RuntimeId,
} from '../../../../../shared/kernel/index.js';
import { AgentRepository } from '../../../application/ports/index.js';
import { Agent, AvatarImage } from '../../../domain/entities/index.js';
import type {
  AgentId,
  AgentName,
  AvatarImageId,
} from '../../../domain/value-objects/index.js';

@Injectable()
export class AgentRepositoryImpl extends AgentRepository {
  constructor(private readonly database: Database) {
    super();
  }

  public override async lockByOwner(ownerId: AccountId): Promise<void> {
    const { writer } = this.database;
    await writer.execute(
      writer.raw
        .sql`SELECT pg_advisory_xact_lock(hashtextextended(${`agents:${ownerId.value}`}, 0))`
        .affectedCount()
        .build(),
    );
  }

  public override async save(agent: Agent): Promise<void> {
    const { id, ownerId, name, avatar, newAvatarImage } = agent;
    const values = {
      ownerId: ownerId.value,
      name: name.value,
      nameKey: name.key,
      description: agent.description,
      instructions: agent.instructions,
      avatar: avatar.toJSON(),
      permissionMode: agent.permissionMode,
      folders: [...agent.folders],
      runtimeId: agent.runtimeId?.value ?? null,
    };

    await this.database.writer.orm.agents.Agent.upsert({
      create: { id: id.value, ...values },
      update: values,
    });
    if (newAvatarImage || avatar.kind !== AvatarKind.Image)
      await this.database.writer.orm.agents.AvatarImage.where({
        agentId: id.value,
      }).deleteFirst();
    if (newAvatarImage)
      await this.database.writer.orm.agents.AvatarImage.create({
        id: newAvatarImage.id.value,
        agentId: id.value,
        bytes: newAvatarImage.bytes,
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

  public override async findByRuntimes(
    runtimeIds: RuntimeId[],
  ): Promise<Agent[]> {
    if (runtimeIds.length === 0) return [];

    const rows = await this.database.reader.orm.agents.Agent.where((agent) =>
      agent.runtimeId.in(runtimeIds.map(({ value }) => value)),
    )
      .orderBy((agent) => agent.id.asc())
      .all();

    return rows.map((row) => restoreAggregate(() => Agent.reconstitute(row)));
  }

  public override async findAvatarImage(
    ownerId: AccountId,
    id: AvatarImageId,
  ): Promise<AvatarImage | null> {
    const { agents } = this.database.reader.orm;
    const row = await agents.AvatarImage.where({ id: id.value }).first();
    if (!row) return null;

    const agent = await agents.Agent.where({
      id: row.agentId,
      ownerId: ownerId.value,
    }).first();

    return agent ? restoreAggregate(() => AvatarImage.reconstitute(row)) : null;
  }
}
