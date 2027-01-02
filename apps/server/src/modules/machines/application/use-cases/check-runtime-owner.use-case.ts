import { Injectable } from '@nestjs/common';

import type { AccountId, RuntimeId } from '../../../../shared/kernel/index.js';
import { MachineRepository, RuntimeRepository } from '../ports/index.js';

@Injectable()
export class CheckRuntimeOwnerUseCase {
  constructor(
    private readonly runtimes: RuntimeRepository,
    private readonly machines: MachineRepository,
  ) {}

  /** Неизвестный runtime не принадлежит никому. */
  public async execute(
    accountId: AccountId,
    runtimeId: RuntimeId,
  ): Promise<boolean> {
    const runtime = await this.runtimes.findById(runtimeId);
    if (!runtime) return false;

    const machine = await this.machines.findById(runtime.machineId);
    return machine?.isOwnedBy(accountId) ?? false;
  }
}
