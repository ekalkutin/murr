import { Injectable } from '@nestjs/common';

import {
  MachineStatus,
  type ListMachinesDto,
  type MachineDto,
} from '@murr/contracts/server/machines';

import {
  WorkspaceId,
  type AccountId,
} from '../../../../shared/kernel/index.js';
import { MachineConnections, MachineRepository } from '../ports/index.js';

@Injectable()
export class ListMachinesUseCase {
  constructor(
    private readonly machines: MachineRepository,
    private readonly connections: MachineConnections,
  ) {}

  public async execute(
    accountId: AccountId,
    dto: ListMachinesDto,
  ): Promise<MachineDto[]> {
    const machines = await this.machines.findByOwner(
      accountId,
      new WorkspaceId(dto.workspaceId),
    );

    return machines.map(({ id, name, lastSeenAt }) => ({
      id: id.value,
      name,
      status: this.connections.has(id)
        ? MachineStatus.Online
        : MachineStatus.Offline,
      lastSeenAt: lastSeenAt?.toISOString() ?? null,
    }));
  }
}
