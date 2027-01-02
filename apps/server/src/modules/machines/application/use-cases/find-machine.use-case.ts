import { Injectable } from '@nestjs/common';

import type { RuntimeKind } from '@murr/contracts/server/machines';

import type { AccountId, RuntimeId } from '../../../../shared/kernel/index.js';
import type { MachineId } from '../../domain/value-objects/index.js';
import { MachineRepository, RuntimeRepository } from '../ports/index.js';

type FoundMachine = Readonly<{
  ownerId: AccountId;
  runtimes: ReadonlyArray<Readonly<{ id: RuntimeId; kind: RuntimeKind }>>;
}>;

@Injectable()
export class FindMachineUseCase {
  constructor(
    private readonly machines: MachineRepository,
    private readonly runtimes: RuntimeRepository,
  ) {}

  public async execute(id: MachineId): Promise<FoundMachine | null> {
    const machine = await this.machines.findById(id);
    if (!machine) return null;

    const runtimes = await this.runtimes.findByMachines([id]);
    return {
      ownerId: machine.ownerId,
      runtimes: runtimes.map((runtime) => ({
        id: runtime.id,
        kind: runtime.kind,
      })),
    };
  }
}
