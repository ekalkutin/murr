import { Injectable } from '@nestjs/common';

import type { ReportedRuntimeDto } from '@murr/contracts/server/machines';

import { UnitOfWork } from '../../../../shared/kernel/index.js';
import { Runtime } from '../../domain/entities/index.js';
import type { MachineId } from '../../domain/value-objects/index.js';
import { RuntimeRepository } from '../ports/index.js';

@Injectable()
export class ReportMachineRuntimesUseCase {
  constructor(
    private readonly runtimes: RuntimeRepository,
    private readonly unitOfWork: UnitOfWork,
  ) {}

  public async execute(
    machineId: MachineId,
    reports: ReportedRuntimeDto[],
  ): Promise<void> {
    await this.unitOfWork.run(async () => {
      await this.runtimes.lockByMachine(machineId);
      const known = await this.runtimes.findByMachines([machineId]);

      for (const report of reports) {
        const runtime = known.find(({ kind }) => kind === report.kind);
        await this.runtimes.save(
          runtime?.update(report) ?? Runtime.create({ machineId, ...report }),
        );
      }
    });
  }
}
