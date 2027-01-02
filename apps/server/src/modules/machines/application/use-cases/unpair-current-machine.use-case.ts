import { Injectable } from '@nestjs/common';

import { UnitOfWork } from '../../../../shared/kernel/index.js';
import type { MachineId } from '../../domain/value-objects/index.js';
import {
  DisconnectReason,
  MachineConnections,
  MachineRepository,
} from '../ports/index.js';

/** Машина отвязывает сама себя: её личность уже подтвердил ключ. */
@Injectable()
export class UnpairCurrentMachineUseCase {
  constructor(
    private readonly machines: MachineRepository,
    private readonly connections: MachineConnections,
    private readonly unitOfWork: UnitOfWork,
  ) {}

  public async execute(id: MachineId): Promise<void> {
    await this.unitOfWork.run(() => this.machines.unpair(id));
    this.connections.close(id, DisconnectReason.Unpaired);
  }
}
