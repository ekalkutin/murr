import { Injectable } from '@nestjs/common';
import { Subject } from 'rxjs';

import type { LinkOfferDto } from '@murr/contracts/daemon/links';
import type {
  AnswerLinkDto,
  MachineDevicesDto,
} from '@murr/contracts/server/machines';

import type { MachineId } from '../domain/value-objects/index.js';

import { MachineConnections } from './ports/index.js';

type LinkAnswer = AnswerLinkDto & Readonly<{ machineId: MachineId }>;

/** Через него модуль связей говорит с подключёнными машинами. */
@Injectable()
export class MachineLinksChannel {
  /** Машина подключилась и готова принять список устройств. */
  public readonly connected = new Subject<MachineId>();
  public readonly answered = new Subject<LinkAnswer>();

  constructor(private readonly connections: MachineConnections) {}

  /** Машина не в сети получит список, когда подключится. */
  public sendDevices(id: MachineId, devices: MachineDevicesDto): void {
    this.connections.find(id)?.sendDevices(devices);
  }

  /** Возвращает `false`, если машина не в сети. */
  public openLink(
    id: MachineId,
    requestId: string,
    offer: LinkOfferDto,
  ): boolean {
    const connection = this.connections.find(id);
    connection?.openLink(requestId, offer);
    return !!connection;
  }
}
