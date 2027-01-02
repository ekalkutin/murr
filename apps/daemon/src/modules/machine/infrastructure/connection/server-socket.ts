import { Logger } from '@nestjs/common';
import { filter, fromEvent, map, merge, type Observable } from 'rxjs';

import {
  MACHINE_UNPAIRED_REASON,
  MachineCloseCode,
  ServerEvent,
  serverEventSchema,
  type DaemonEventDto,
  type ServerEventDto,
} from '@murr/contracts/server/machines';

import {
  MachineConnectedElsewhere,
  MachineUnpaired,
} from '../../application/exceptions/index.js';

import { ConnectionLost } from './connection-lost.exception.js';
import { MachineUnknown } from './machine-unknown.exception.js';
import { UnsupportedProtocol } from './unsupported-protocol.exception.js';

/** WebSocket, который говорит событиями из контракта. */
export class ServerSocket {
  public readonly events: Observable<ServerEventDto>;
  private readonly logger = new Logger('Connection');
  private readonly socket: WebSocket;

  constructor(url: URL) {
    this.socket = new WebSocket(url);

    const messages = fromEvent<MessageEvent>(this.socket, 'message').pipe(
      map(({ data }) => this.parse(data)),
      filter((event) => event !== null),
    );
    const closing = fromEvent<CloseEvent>(this.socket, 'close').pipe(
      map(({ code, reason }): never => {
        throw this.closeError(code, reason);
      }),
    );
    this.events = merge(messages, closing);
  }

  public send(event: DaemonEventDto): void {
    this.socket.send(JSON.stringify(event));
  }

  public close(): void {
    this.socket.close();
  }

  /** Новый сервер может прислать события, о которых этот daemon ещё не знает. */
  private parse(data: unknown): ServerEventDto | null {
    try {
      const message: unknown = JSON.parse(String(data));
      const event = serverEventSchema.parse(message);
      if (event.event === ServerEvent.Agents)
        this.warnAboutUnknown(message, event.data.agents.length);
      return event;
    } catch {
      return null;
    }
  }

  /** Контракт отбрасывает агентов, которых умеет запускать только новый daemon. */
  private warnAboutUnknown(message: unknown, knownCount: number): void {
    const { data } = message as { data: { agents: unknown[] } };
    const count = data.agents.length - knownCount;
    if (count > 0)
      this.logger.warn(`${count} agents need a newer version of Murr`);
  }

  private closeError(code: number, reason: string): Error {
    switch (code) {
      case MachineCloseCode.Unpaired:
        // Прежний сервер так отвечает и машине, о которой просто не знает.
        return reason === MACHINE_UNPAIRED_REASON
          ? new MachineUnpaired()
          : new MachineUnknown();
      case MachineCloseCode.Unknown:
        return new MachineUnknown();
      case MachineCloseCode.ConnectedElsewhere:
        return new MachineConnectedElsewhere();
      case MachineCloseCode.UnsupportedProtocol:
        return new UnsupportedProtocol();
      default:
        return new ConnectionLost();
    }
  }
}
