import type { LinkOfferDto } from '@murr/contracts/daemon/links';
import type {
  MachineAgentsDto,
  MachineDevicesDto,
  RuntimeKind,
} from '@murr/contracts/server/machines';

import type { MachineId } from '../../domain/value-objects/index.js';

export const DisconnectReason = {
  Unpaired: 'unpaired',
  ConnectedElsewhere: 'connected-elsewhere',
  /** Машины в базе нет, но её и не отвязывали. */
  Unknown: 'unknown',
} as const;
export type DisconnectReason =
  (typeof DisconnectReason)[keyof typeof DisconnectReason];

export type MachineConnection = Readonly<{
  isOpen: () => boolean;
  updateRuntime: (kind: RuntimeKind) => void;
  sendAgents: (agents: MachineAgentsDto) => void;
  settleAgents: (agentIds: string[]) => void;
  cancelRuntimeUpdate: (kind: RuntimeKind) => void;
  sendDevices: (devices: MachineDevicesDto) => void;
  openLink: (requestId: string, offer: LinkOfferDto) => void;
  close: (reason: DisconnectReason) => void;
}>;

/** Открытые соединения машин. Машина в сети, пока её соединение здесь. */
export abstract class MachineConnections {
  /** Закрывает прежнее соединение этой машины, если оно было. */
  public abstract add(id: MachineId, connection: MachineConnection): void;
  /** Не трогает соединение, которое уже пришло на смену. */
  public abstract remove(id: MachineId, connection: MachineConnection): void;
  public abstract find(id: MachineId): MachineConnection | null;
  public abstract has(id: MachineId): boolean;
  /** Сообщает машине причину и забывает соединение. */
  public abstract close(id: MachineId, reason: DisconnectReason): void;
}
