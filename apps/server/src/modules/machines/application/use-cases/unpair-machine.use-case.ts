import { Injectable } from '@nestjs/common';

import { UnitOfWork, type AccountId } from '../../../../shared/kernel/index.js';
import type { MachineId } from '../../domain/value-objects/index.js';
import { MachineNotFound } from '../exceptions/index.js';
import {
  DisconnectReason,
  MachineConnections,
  MachineRepository,
} from '../ports/index.js';

@Injectable()
export class UnpairMachineUseCase {
  constructor(
    private readonly machines: MachineRepository,
    private readonly connections: MachineConnections,
    private readonly unitOfWork: UnitOfWork,
  ) {}

  public async execute(accountId: AccountId, id: MachineId): Promise<void> {
    const machine = await this.machines.findById(id);
    if (!machine?.isOwnedBy(accountId)) throw new MachineNotFound();

    await this.unitOfWork.run(() => this.machines.unpair(id));
    this.connections.close(id, DisconnectReason.Unpaired);
  }
}
