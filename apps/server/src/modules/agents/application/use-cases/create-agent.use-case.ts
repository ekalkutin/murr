import { Injectable } from '@nestjs/common';

import type { AgentDto, CreateAgentDto } from '@murr/contracts/server/agents';

import {
  RuntimeId,
  UnitOfWork,
  type AccountId,
} from '../../../../shared/kernel/index.js';
import { CheckRuntimeOwnerUseCase } from '../../../machines/index.js';
import { Agent } from '../../domain/entities/index.js';
import { AgentName } from '../../domain/value-objects/index.js';
import { AgentNameTaken, RuntimeNotFound } from '../exceptions/index.js';
import { fromNewAvatarDto, toAgentDto } from '../mappers/index.js';
import { AgentRepository } from '../ports/index.js';

import { SyncMachineAgentsUseCase } from './sync-machine-agents.use-case.js';

@Injectable()
export class CreateAgentUseCase {
  constructor(
    private readonly agents: AgentRepository,
    private readonly checkRuntimeOwner: CheckRuntimeOwnerUseCase,
    private readonly unitOfWork: UnitOfWork,
    private readonly syncMachineAgents: SyncMachineAgentsUseCase,
  ) {}

  public async execute(
    accountId: AccountId,
    dto: CreateAgentDto,
  ): Promise<AgentDto> {
    const { description, instructions, permissionMode, folders } = dto;
    const name = new AgentName(dto.name);
    const runtimeId = new RuntimeId(dto.runtimeId);
    const agent = Agent.create({
      ownerId: accountId,
      name,
      description,
      instructions,
      avatar: fromNewAvatarDto(dto.avatar),
      permissionMode,
      folders,
      runtimeId,
    });

    await this.unitOfWork.run(async () => {
      await this.agents.lockByOwner(accountId);
      if (!(await this.checkRuntimeOwner.execute(accountId, runtimeId)))
        throw new RuntimeNotFound();
      if (await this.agents.findByName(accountId, name))
        throw new AgentNameTaken();

      await this.agents.save(agent);
    });

    await this.syncMachineAgents.execute(accountId);

    return toAgentDto(agent);
  }
}
