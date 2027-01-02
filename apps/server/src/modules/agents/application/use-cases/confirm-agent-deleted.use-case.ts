import { Injectable } from '@nestjs/common';

import { UnitOfWork } from '../../../../shared/kernel/index.js';
import type { MachineId } from '../../../machines/index.js';
import type { AgentId } from '../../domain/value-objects/index.js';
import { AgentDeletionRepository } from '../ports/index.js';

@Injectable()
export class ConfirmAgentDeletedUseCase {
  constructor(
    private readonly deletions: AgentDeletionRepository,
    private readonly unitOfWork: UnitOfWork,
  ) {}

  public async execute(agentId: AgentId, machineId: MachineId): Promise<void> {
    await this.unitOfWork.run(() => this.deletions.confirm(agentId, machineId));
  }
}
