import { Injectable } from '@nestjs/common';

import type { AccountId } from '../../../../shared/kernel/index.js';
import type { MachineId } from '../../domain/value-objects/index.js';
import { MachineRepository } from '../ports/index.js';

@Injectable()
export class FindOwnerMachinesUseCase {
  constructor(private readonly machines: MachineRepository) {}

  public async execute(accountId: AccountId): Promise<MachineId[]> {
    const machines = await this.machines.findByOwner(accountId);

    return machines.map(({ id }) => id);
  }
}
