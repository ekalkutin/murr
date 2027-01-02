import { Injectable } from '@nestjs/common';

import { UnitOfWork, type AccountId } from '../../../../shared/kernel/index.js';
import type { AgentId } from '../../domain/value-objects/index.js';
import { AgentNotFound } from '../exceptions/index.js';
import { AgentRepository } from '../ports/index.js';

@Injectable()
export class DeleteAgentUseCase {
  constructor(
    private readonly agents: AgentRepository,
    private readonly unitOfWork: UnitOfWork,
  ) {}

  public async execute(accountId: AccountId, id: AgentId): Promise<void> {
    await this.unitOfWork.run(async () => {
      await this.agents.lockByOwner(accountId);
      const agent = await this.agents.findById(id);
      if (!agent?.isOwnedBy(accountId)) throw new AgentNotFound();

      await this.agents.delete(id);
    });
  }
}
