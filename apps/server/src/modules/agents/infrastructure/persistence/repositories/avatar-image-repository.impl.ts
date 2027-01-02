import { Injectable } from '@nestjs/common';

import {
  Database,
  restoreAggregate,
} from '../../../../../shared/database/index.js';
import { AvatarImageRepository } from '../../../application/ports/index.js';
import { AvatarImage } from '../../../domain/entities/index.js';
import type {
  AgentId,
  AvatarImageId,
} from '../../../domain/value-objects/index.js';

@Injectable()
export class AvatarImageRepositoryImpl extends AvatarImageRepository {
  constructor(private readonly database: Database) {
    super();
  }

  public override async save(image: AvatarImage): Promise<void> {
    const { id, agentId, bytes } = image;
    const values = { agentId: agentId.value, bytes };

    await this.database.writer.orm.agents.AvatarImage.upsert({
      create: { id: id.value, ...values },
      update: values,
    });
  }

  public override async deleteByAgent(agentId: AgentId): Promise<void> {
    await this.database.writer.orm.agents.AvatarImage.where({
      agentId: agentId.value,
    }).deleteFirst();
  }

  public override async findById(
    id: AvatarImageId,
  ): Promise<AvatarImage | null> {
    const row = await this.database.reader.orm.agents.AvatarImage.where({
      id: id.value,
    }).first();

    return row ? restoreAggregate(() => AvatarImage.reconstitute(row)) : null;
  }
}
