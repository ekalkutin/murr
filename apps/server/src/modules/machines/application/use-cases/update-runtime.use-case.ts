import { Injectable } from '@nestjs/common';

import { RuntimeUpdateStatus } from '@murr/contracts/server/machines';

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
export class UpdateRuntimeUseCase {
  constructor(
    private readonly runtimes: RuntimeRepository,
    private readonly machines: MachineRepository,
    private readonly connections: MachineConnections,
    private readonly unitOfWork: UnitOfWork,
  ) {}

  public async execute(accountId: AccountId, id: RuntimeId): Promise<void> {
    const runtime = await this.runtimes.findById(id);
    // Runtime исчезает только вместе с машиной.
    if (!runtime) throw new MachineNotFound();

    const machine = await this.machines.findById(runtime.machineId);
    if (!machine?.isOwnedBy(accountId)) throw new MachineNotFound();

    const connection = this.connections.find(machine.id);
    if (!connection) throw new MachineOffline();

    // До команды: иначе эта запись затёрла бы ответ машины.
    await this.unitOfWork.run(() =>
      this.runtimes.save(
        runtime.update({
          status: runtime.status,
          version: runtime.version,
          availableVersion: runtime.availableVersion,
          updateStatus: RuntimeUpdateStatus.Updating,
        }),
      ),
    );
    connection.updateRuntime(runtime.kind);
  }
}
