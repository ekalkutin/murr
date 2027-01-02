import { Injectable } from '@nestjs/common';

import type { MachineUpdateStatus } from '@murr/contracts/server/machines';

import { UnitOfWork } from '../../../../shared/kernel/index.js';
import type { MachineId } from '../../domain/value-objects/index.js';
import { MachineRepository } from '../ports/index.js';

@Injectable()
export class ReportMachineUpdateUseCase {
  constructor(
    private readonly machines: MachineRepository,
    private readonly unitOfWork: UnitOfWork,
  ) {}

  public async execute(
    id: MachineId,
    updateStatus: MachineUpdateStatus | null,
  ): Promise<void> {
    await this.unitOfWork.run(() =>
      this.machines.saveReport(id, { updateStatus }),
    );
  }
}
