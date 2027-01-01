import { Injectable } from '@nestjs/common';

import type { MachineId } from '../../domain/value-objects/index.js';
import { MachineConnections, type MachineConnection } from '../ports/index.js';

@Injectable()
export class DisconnectMachineUseCase {
  constructor(private readonly connections: MachineConnections) {}

  public execute(id: MachineId, connection: MachineConnection): void {
    this.connections.remove(id, connection);
  }
}
