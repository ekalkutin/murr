import { Injectable } from '@nestjs/common';

import { UnitOfWork, type AccountId } from '../../../../shared/kernel/index.js';
import { FindOwnerMachinesUseCase } from '../../../machines/index.js';
import type { AgentId } from '../../domain/value-objects/index.js';
import { AgentNotFound } from '../exceptions/index.js';
import { AgentDeletionRepository, AgentRepository } from '../ports/index.js';

import { SyncMachineAgentsUseCase } from './sync-machine-agents.use-case.js';

@Injectable()
export class DeleteAgentUseCase {
  constructor(
    private readonly agents: AgentRepository,
    private readonly deletions: AgentDeletionRepository,
    private readonly findOwnerMachines: FindOwnerMachinesUseCase,
    private readonly unitOfWork: UnitOfWork,
    private readonly syncMachineAgents: SyncMachineAgentsUseCase,
  ) {}

  public async execute(accountId: AccountId, id: AgentId): Promise<void> {
    await this.unitOfWork.run(async () => {
      await this.agents.lockByOwner(accountId);
      const agent = await this.agents.findById(id);
      if (!agent?.isOwnedBy(accountId)) throw new AgentNotFound();

      await this.agents.delete(id);
      // Агент мог работать на любой из них: чаты остаются на прежней машине.
      await this.deletions.add(
        { agentId: id, folders: agent.folders },
        await this.findOwnerMachines.execute(accountId),
      );
    });
    await this.syncMachineAgents.execute(accountId);
  }
}
