import { Injectable } from '@nestjs/common';

import {
  MACHINE_PROTOCOL_VERSION,
  type MachineUpdateStatus,
} from '@murr/contracts/server/machines';

import { UnitOfWork } from '../../../../shared/kernel/index.js';
import type { MachineId } from '../../domain/value-objects/index.js';
import {
  DisconnectReason,
  MachineConnections,
  MachineRepository,
  type MachineConnection,
} from '../ports/index.js';

type ConnectMachineParams = Readonly<{
  id: MachineId;
  nonce: string;
  signature: string;
  protocolVersion: number;
  version: string;
  updateStatus: MachineUpdateStatus | null;
  connection: MachineConnection;
}>;

export const ConnectResult = {
  Connected: 'connected',
  Unpaired: 'unpaired',
  /** Такой машины нет, или её ключ другой. */
  Unknown: 'unknown',
  UnsupportedProtocol: 'unsupported-protocol',
  /** Соединение закрылось, пока сервер проверял машину. */
  Closed: 'closed',
} as const;
export type ConnectResult = (typeof ConnectResult)[keyof typeof ConnectResult];

@Injectable()
export class ConnectMachineUseCase {
  constructor(
    private readonly machines: MachineRepository,
    private readonly connections: MachineConnections,
    private readonly unitOfWork: UnitOfWork,
  ) {}

  public async execute(params: ConnectMachineParams): Promise<ConnectResult> {
    const { id, nonce, signature, connection } = params;
    const report = {
      version: params.version,
      updateStatus: params.updateStatus,
    };

    const machine = await this.machines.findById(id);
    if (!machine?.hasSigned(nonce, signature))
      return this.explainMissing(params);

    // Машина не в сети, но её владелец должен видеть, что она обновляется.
    if (params.protocolVersion !== MACHINE_PROTOCOL_VERSION) {
      await this.unitOfWork.run(() => this.machines.saveReport(id, report));
      return ConnectResult.UnsupportedProtocol;
    }

    // Закрывшееся за время проверки соединение уже никто не убрал бы.
    if (!connection.isOpen()) return ConnectResult.Closed;
    this.connections.add(id, connection);

    // Только после add(): отвязка до него не нашла бы это соединение.
    const isPaired = await this.unitOfWork.run(async () => {
      await this.machines.saveReport(id, report);
      return this.machines.markSeen(id, new Date());
    });
    if (isPaired) return ConnectResult.Connected;

    const result = await this.explainMissing(params);
    this.connections.close(
      id,
      result === ConnectResult.Unpaired
        ? DisconnectReason.Unpaired
        : DisconnectReason.Unknown,
    );
    return result;
  }

  /**
   * По ответу `Unpaired` машина стирает чаты, поэтому его получает только та,
   * которую отвязали. После отката базы сервер может не знать и привязанную.
   */
  private async explainMissing({
    id,
    nonce,
    signature,
  }: ConnectMachineParams): Promise<
    typeof ConnectResult.Unpaired | typeof ConnectResult.Unknown
  > {
    const key = await this.machines.findUnpairedKey(id);

    return key?.hasAuthenticated(id, nonce, signature)
      ? ConnectResult.Unpaired
      : ConnectResult.Unknown;
  }
}
