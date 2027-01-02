import { Injectable } from '@nestjs/common';

import {
  MachineStatus,
  type MachineDto,
  type RuntimeDto,
} from '@murr/contracts/server/machines';

import type { AccountId } from '../../../../shared/kernel/index.js';
import type { Runtime } from '../../domain/entities/index.js';
import {
  MachineConnections,
  MachineRepository,
  RuntimeRepository,
} from '../ports/index.js';

@Injectable()
export class ListMachinesUseCase {
  constructor(
    private readonly machines: MachineRepository,
    private readonly runtimes: RuntimeRepository,
    private readonly connections: MachineConnections,
  ) {}

  public async execute(accountId: AccountId): Promise<MachineDto[]> {
    const machines = await this.machines.findByOwner(accountId);
    const runtimes = await this.runtimes.findByMachines(
      machines.map(({ id }) => id),
    );

    return machines.map((machine) => ({
      id: machine.id.value,
      name: machine.name,
      publicKey: machine.publicKey.value,
      status: this.connections.has(machine.id)
        ? MachineStatus.Online
        : MachineStatus.Offline,
      lastSeenAt: machine.lastSeenAt?.toISOString() ?? null,
      version: machine.version,
      updateStatus: machine.updateStatus,
      runtimes: runtimes
        .filter(({ machineId }) => machineId.equals(machine.id))
        .map(toRuntimeDto),
    }));
  }
}

const toRuntimeDto = ({
  id,
  kind,
  status,
  version,
  availableVersion,
  updateStatus,
}: Runtime): RuntimeDto => ({
  id: id.value,
  kind,
  status,
  version,
  availableVersion,
  updateStatus,
});
