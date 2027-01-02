import { Injectable } from '@nestjs/common';
import { Subject } from 'rxjs';

import type {
  MachineAgentsDto,
  OfferAgentsDto,
} from '@murr/contracts/server/machines';

import type { MachineId } from '../domain/value-objects/index.js';

import { MachineConnections } from './ports/index.js';

type AgentDeletion = Readonly<{ machineId: MachineId; agentId: string }>;
type AgentsOffer = Readonly<{ machineId: MachineId; offer: OfferAgentsDto }>;

/** Через него модуль агентов говорит с подключёнными машинами. */
@Injectable()
export class MachineAgentsChannel {
  /** Машина подключилась и готова принять список агентов. */
  public readonly connected = new Subject<MachineId>();
  /** Машина удалила агента, см. `DaemonEvent.ConfirmAgentDeleted`. */
  public readonly deleted = new Subject<AgentDeletion>();

  /** Машина помнит агентов, которых нет в списке сервера. */
  public readonly offered = new Subject<AgentsOffer>();

  constructor(private readonly connections: MachineConnections) {}

  /** Машина не в сети получит список, когда подключится. */
  public send(id: MachineId, agents: MachineAgentsDto): void {
    this.connections.find(id)?.sendAgents(agents);
  }

  /** Об этих предложенных агентах сервер решил, предлагать их больше не нужно. */
  public settle(id: MachineId, agentIds: string[]): void {
    this.connections.find(id)?.settleAgents(agentIds);
  }
}
