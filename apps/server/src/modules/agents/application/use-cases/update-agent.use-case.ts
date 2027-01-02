import { Injectable } from '@nestjs/common';

import type { AgentDto, UpdateAgentDto } from '@murr/contracts/server/agents';

import {
  RuntimeId,
  UnitOfWork,
  type AccountId,
} from '../../../../shared/kernel/index.js';
import { CheckRuntimeOwnerUseCase } from '../../../machines/index.js';
import {
  AgentName,
  AvatarImageId,
  ImageAvatar,
  type AgentId,
} from '../../domain/value-objects/index.js';
import {
  AgentNameTaken,
  AgentNotFound,
  AvatarImageNotFound,
  RuntimeNotFound,
} from '../exceptions/index.js';
import { fromNewAvatarDto, toAgentDto } from '../mappers/index.js';
import { AgentRepository } from '../ports/index.js';

import { SyncMachineAgentsUseCase } from './sync-machine-agents.use-case.js';

@Injectable()
export class UpdateAgentUseCase {
  constructor(
    private readonly agents: AgentRepository,
    private readonly checkRuntimeOwner: CheckRuntimeOwnerUseCase,
    private readonly unitOfWork: UnitOfWork,
    private readonly syncMachineAgents: SyncMachineAgentsUseCase,
  ) {}

  public async execute(
    accountId: AccountId,
    id: AgentId,
    dto: UpdateAgentDto,
  ): Promise<AgentDto> {
    const { description, instructions, permissionMode, folders } = dto;
    const name = new AgentName(dto.name);
    const runtimeId = dto.runtimeId ? new RuntimeId(dto.runtimeId) : null;
    const avatar =
      'imageId' in dto.avatar
        ? new ImageAvatar(new AvatarImageId(dto.avatar.imageId))
        : fromNewAvatarDto(dto.avatar);

    const updated = await this.unitOfWork.run(async () => {
      await this.agents.lockByOwner(accountId);
      const agent = await this.agents.findById(id);
      if (!agent?.isOwnedBy(accountId)) throw new AgentNotFound();
      if (
        avatar instanceof ImageAvatar &&
        !agent.hasAvatarImage(avatar.imageId)
      )
        throw new AvatarImageNotFound();
      if (
        runtimeId &&
        !(await this.checkRuntimeOwner.execute(accountId, runtimeId))
      )
        throw new RuntimeNotFound();

      const namesake = await this.agents.findByName(accountId, name);
      if (namesake && !namesake.id.equals(id)) throw new AgentNameTaken();

      const changed = agent.update({
        name,
        description,
        instructions,
        avatar,
        permissionMode,
        folders,
        runtimeId,
      });
      await this.agents.save(changed);

      return changed;
    });
    await this.syncMachineAgents.execute(accountId);

    return toAgentDto(updated);
  }
}
