import { Injectable } from '@nestjs/common';

import {
  DisconnectReason,
  MachineConnections,
  type MachineConnection,
} from '../../application/ports/index.js';
import type { MachineId } from '../../domain/value-objects/index.js';

/** Хранит соединения в памяти, поэтому сервер должен быть один. */
@Injectable()
export class MachineConnectionsImpl extends MachineConnections {
  private readonly connections = new Map<string, MachineConnection>();

  public override add(id: MachineId, connection: MachineConnection): void {
    const previous = this.connections.get(id.value);
    this.connections.set(id.value, connection);
    previous?.close(DisconnectReason.ConnectedElsewhere);
  }

  public override remove(id: MachineId, connection: MachineConnection): void {
    if (this.connections.get(id.value) === connection)
      this.connections.delete(id.value);
  }

  public override find(id: MachineId): MachineConnection | null {
    return this.connections.get(id.value) ?? null;
  }

  public override has(id: MachineId): boolean {
    return this.connections.has(id.value);
  }

  public override closeUnpaired(id: MachineId): void {
    this.connections.get(id.value)?.close(DisconnectReason.Unpaired);
    this.connections.delete(id.value);
  }
}
