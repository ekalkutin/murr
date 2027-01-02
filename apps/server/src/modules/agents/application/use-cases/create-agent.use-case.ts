import { Injectable } from '@nestjs/common';

import type { AgentDto, CreateAgentDto } from '@murr/contracts/server/agents';

import {
  RuntimeId,
  UnitOfWork,
  type AccountId,
} from '../../../../shared/kernel/index.js';
import { CheckRuntimeOwnerUseCase } from '../../../machines/index.js';
import { Agent } from '../../domain/entities/index.js';
import { AgentId, AgentName } from '../../domain/value-objects/index.js';
import { AgentNameTaken, RuntimeNotFound } from '../exceptions/index.js';
import { fromNewAvatar, toAgentDto } from '../mappers/index.js';
import { AgentRepository, AvatarImageRepository } from '../ports/index.js';

@Injectable()
export class CreateAgentUseCase {
  constructor(
    private readonly agents: AgentRepository,
    private readonly avatarImages: AvatarImageRepository,
    private readonly checkRuntimeOwner: CheckRuntimeOwnerUseCase,
    private readonly unitOfWork: UnitOfWork,
  ) {}

  public async execute(
    accountId: AccountId,
    dto: CreateAgentDto,
  ): Promise<AgentDto> {
    const { description, instructions } = dto;
    const id = new AgentId();
    const name = new AgentName(dto.name);
    const runtimeId = new RuntimeId(dto.runtimeId);
    const { avatar, image } = fromNewAvatar(id, dto.avatar);
    const agent = Agent.create({
      id,
      ownerId: accountId,
      name,
      description,
      instructions,
      avatar,
      runtimeId,
    });

    await this.unitOfWork.run(async () => {
      if (!(await this.checkRuntimeOwner.execute(accountId, runtimeId)))
        throw new RuntimeNotFound();
      if (await this.agents.findByName(accountId, name))
        throw new AgentNameTaken();

      await this.agents.save(agent);
      if (image) await this.avatarImages.save(image);
    });

    return toAgentDto(agent);
  }
}
