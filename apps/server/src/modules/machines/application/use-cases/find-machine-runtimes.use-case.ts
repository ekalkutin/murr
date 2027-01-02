import { Injectable } from '@nestjs/common';

import type { RuntimeKind } from '@murr/contracts/server/machines';

import type { RuntimeId } from '../../../../shared/kernel/index.js';
import type { MachineId } from '../../domain/value-objects/index.js';
import { RuntimeRepository } from '../ports/index.js';

type MachineRuntime = Readonly<{ id: RuntimeId; kind: RuntimeKind }>;

@Injectable()
export class FindMachineRuntimesUseCase {
  constructor(private readonly runtimes: RuntimeRepository) {}

  public async execute(machineId: MachineId): Promise<MachineRuntime[]> {
    const runtimes = await this.runtimes.findByMachines([machineId]);

    return runtimes.map(({ id, kind }) => ({ id, kind }));
  }
}
