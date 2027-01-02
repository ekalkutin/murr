import { Injectable } from '@nestjs/common';

import { UnitOfWork } from '../../../../shared/kernel/index.js';
import type { MachineId } from '../../domain/value-objects/index.js';
import {
  DisconnectReason,
  MachineConnections,
  MachineRepository,
} from '../ports/index.js';

@Injectable()
export class MarkMachineSeenUseCase {
  constructor(
    private readonly machines: MachineRepository,
    private readonly connections: MachineConnections,
    private readonly unitOfWork: UnitOfWork,
  ) {}

  public async execute(id: MachineId): Promise<void> {
    const isPaired = await this.unitOfWork.run(() =>
      this.machines.markSeen(id, new Date()),
    );
    if (isPaired) return;

    const key = await this.machines.findUnpairedKey(id);
    this.connections.close(
      id,
      key ? DisconnectReason.Unpaired : DisconnectReason.Unknown,
    );
  }
}
