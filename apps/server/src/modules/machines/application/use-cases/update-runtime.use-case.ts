import { Injectable } from '@nestjs/common';

import { RuntimeUpdateStatus } from '@murr/contracts/server/machines';

import {
  UnitOfWork,
  type AccountId,
  type RuntimeId,
} from '../../../../shared/kernel/index.js';
import type { Runtime } from '../../domain/entities/index.js';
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
    const { kind, machineId } = await this.findRuntime(id);

    const machine = await this.machines.findById(machineId);
    if (!machine?.isOwnedBy(accountId)) throw new MachineNotFound();
    if (!this.connections.find(machineId)) throw new MachineOffline();

    // До команды: иначе эта запись затёрла бы ответ машины.
    await this.unitOfWork.run(async () => {
      await this.runtimes.lockByMachine(machineId);
      const runtime = await this.findRuntime(id);

      await this.runtimes.save(
        runtime.update({
          status: runtime.status,
          version: runtime.version,
          availableVersion: runtime.availableVersion,
          updateStatus: RuntimeUpdateStatus.Updating,
        }),
      );
    });

    // Пока шла запись, машина могла подключиться заново.
    const connection = this.connections.find(machineId);
    if (!connection) throw new MachineOffline();
    connection.updateRuntime(kind);
  }

  /** Runtime исчезает только вместе с машиной. */
  private async findRuntime(id: RuntimeId): Promise<Runtime> {
    const runtime = await this.runtimes.findById(id);
    if (!runtime) throw new MachineNotFound();

    return runtime;
  }
}
