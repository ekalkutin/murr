import { Injectable } from '@nestjs/common';

import { UnitOfWork } from '../../../../shared/kernel/index.js';
import type { MachineId } from '../../domain/value-objects/index.js';
import {
  MachineConnections,
  MachineRepository,
  type MachineConnection,
} from '../ports/index.js';

type ConnectMachineParams = Readonly<{
  id: MachineId;
  nonce: string;
  signature: string;
  connection: MachineConnection;
}>;

@Injectable()
export class ConnectMachineUseCase {
  constructor(
    private readonly machines: MachineRepository,
    private readonly connections: MachineConnections,
    private readonly unitOfWork: UnitOfWork,
  ) {}

  /** Возвращает `false`, если машину подключить нельзя. */
  public async execute(params: ConnectMachineParams): Promise<boolean> {
    const { id, nonce, signature, connection } = params;

    const machine = await this.machines.findById(id);
    if (!machine?.hasSigned(nonce, signature)) return false;

    // Закрывшееся за время проверки соединение уже никто не убрал бы.
    if (!connection.isOpen()) return false;
    this.connections.add(id, connection);

    // Только после add(): отвязка до него не нашла бы это соединение.
    const isPaired = await this.unitOfWork.run(() =>
      this.machines.markSeen(id, new Date()),
    );
    if (!isPaired) this.connections.closeUnpaired(id);

    return isPaired;
  }
}
