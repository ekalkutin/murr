import { Injectable } from '@nestjs/common';

import type { AgentDto } from '@murr/contracts/server/agents';

import type { AccountId } from '../../../../shared/kernel/index.js';
import { toAgentDto } from '../mappers/index.js';
import { AgentRepository } from '../ports/index.js';

@Injectable()
export class ListAgentsUseCase {
  constructor(private readonly agents: AgentRepository) {}

  public async execute(accountId: AccountId): Promise<AgentDto[]> {
    const agents = await this.agents.findByOwner(accountId);

    return agents.map(toAgentDto);
  }
}
