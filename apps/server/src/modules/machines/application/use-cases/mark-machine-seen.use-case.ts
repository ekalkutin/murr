import { Injectable } from '@nestjs/common';

import { UnitOfWork } from '../../../../shared/kernel/index.js';
import type { MachineId } from '../../domain/value-objects/index.js';
import { MachineRepository } from '../ports/index.js';

@Injectable()
export class MarkMachineSeenUseCase {
  constructor(
    private readonly machines: MachineRepository,
    private readonly unitOfWork: UnitOfWork,
  ) {}

  public async execute(id: MachineId): Promise<void> {
    await this.unitOfWork.run(() => this.machines.markSeen(id, new Date()));
  }
}
