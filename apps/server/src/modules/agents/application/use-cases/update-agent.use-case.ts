import { Injectable } from '@nestjs/common';

import type {
  AgentAvatarDto,
  AgentDto,
  UpdateAgentDto,
} from '@murr/contracts/server/agents';

import {
  RuntimeId,
  UnitOfWork,
  type AccountId,
} from '../../../../shared/kernel/index.js';
import { CheckRuntimeOwnerUseCase } from '../../../machines/index.js';
import type { Agent } from '../../domain/entities/index.js';
import { AgentName, type AgentId } from '../../domain/value-objects/index.js';
import {
  AgentNameTaken,
  AgentNotFound,
  AvatarImageNotFound,
  RuntimeNotFound,
} from '../exceptions/index.js';
import { fromNewAvatar, toAgentDto } from '../mappers/index.js';
import { AgentRepository, AvatarImageRepository } from '../ports/index.js';

@Injectable()
export class UpdateAgentUseCase {
  constructor(
    private readonly agents: AgentRepository,
    private readonly avatarImages: AvatarImageRepository,
    private readonly checkRuntimeOwner: CheckRuntimeOwnerUseCase,
    private readonly unitOfWork: UnitOfWork,
  ) {}

  public async execute(
    accountId: AccountId,
    id: AgentId,
    dto: UpdateAgentDto,
  ): Promise<AgentDto> {
    const { description, instructions } = dto;
    const name = new AgentName(dto.name);
    const runtimeId = dto.runtimeId ? new RuntimeId(dto.runtimeId) : null;

    return this.unitOfWork.run(async () => {
      const agent = await this.agents.findById(id);
      if (!agent?.isOwnedBy(accountId)) throw new AgentNotFound();
      if (
        runtimeId &&
        !(await this.checkRuntimeOwner.execute(accountId, runtimeId))
      )
        throw new RuntimeNotFound();

      const namesake = await this.agents.findByName(accountId, name);
      if (namesake && !namesake.id.equals(id)) throw new AgentNameTaken();

      const avatar = await this.replaceAvatar(agent, dto.avatar);
      const updated = agent.update({
        name,
        description,
        instructions,
        avatar,
        runtimeId,
      });
      await this.agents.save(updated);

      return toAgentDto(updated);
    });
  }

  private async replaceAvatar(
    agent: Agent,
    dto: UpdateAgentDto['avatar'],
  ): Promise<AgentAvatarDto> {
    if ('imageId' in dto) {
      if (!agent.hasAvatarImage(dto.imageId)) throw new AvatarImageNotFound();
      return dto;
    }

    const { avatar, image } = fromNewAvatar(agent.id, dto);
    await this.avatarImages.deleteByAgent(agent.id);
    if (image) await this.avatarImages.save(image);
    return avatar;
  }
}
