import { Injectable } from '@nestjs/common';

import {
  MachineStatus,
  type MachineDto,
} from '@murr/contracts/server/machines';

import type { AccountId } from '../../../../shared/kernel/index.js';
import { MachineConnections, MachineRepository } from '../ports/index.js';

@Injectable()
export class ListMachinesUseCase {
  constructor(
    private readonly machines: MachineRepository,
    private readonly connections: MachineConnections,
  ) {}

  public async execute(accountId: AccountId): Promise<MachineDto[]> {
    const machines = await this.machines.findByOwner(accountId);

    return machines.map(({ id, name, lastSeenAt, version, updateStatus }) => ({
      id: id.value,
      name,
      status: this.connections.has(id)
        ? MachineStatus.Online
        : MachineStatus.Offline,
      lastSeenAt: lastSeenAt?.toISOString() ?? null,
      version,
      updateStatus,
    }));
  }
}
