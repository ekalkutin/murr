import { Injectable } from '@nestjs/common';

import {
  UnitOfWork,
  type AccountId,
  type RuntimeId,
} from '../../../../shared/kernel/index.js';
import { MachineNotFound, MachineOffline } from '../exceptions/index.js';
import {
  MachineConnections,
  MachineRepository,
  RuntimeRepository,
} from '../ports/index.js';

@Injectable()
export class CancelRuntimeUpdateUseCase {
  constructor(
    private readonly runtimes: RuntimeRepository,
    private readonly machines: MachineRepository,
    private readonly connections: MachineConnections,
    private readonly unitOfWork: UnitOfWork,
  ) {}

  public async execute(accountId: AccountId, id: RuntimeId): Promise<void> {
    const runtime = await this.runtimes.findById(id);
    if (!runtime) throw new MachineNotFound();
    const machine = await this.machines.findById(runtime.machineId);
    if (!machine?.isOwnedBy(accountId)) throw new MachineNotFound();

    const connection = this.connections.find(machine.id);
    if (!connection) throw new MachineOffline();

    // До команды: если обновление уже началось, машина сообщит об этом позже.
    await this.unitOfWork.run(async () => {
      await this.runtimes.lockByMachine(machine.id);
      const current = await this.runtimes.findById(id);
      if (current) await this.runtimes.save(current.cancelUpdate());
    });
    connection.cancelRuntimeUpdate(runtime.kind);
  }
}
