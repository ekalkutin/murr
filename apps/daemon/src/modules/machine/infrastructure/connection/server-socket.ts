import { filter, fromEvent, map, merge, type Observable } from 'rxjs';

import {
  MachineCloseCode,
  serverEventSchema,
  type DaemonEventDto,
  type ServerEventDto,
} from '@murr/contracts/server/machines';

import {
  MachineConnectedElsewhere,
  MachineUnpaired,
} from '../../application/exceptions/index.js';

import { ConnectionLost } from './connection-lost.exception.js';

/** WebSocket, который говорит событиями из контракта. */
export class ServerSocket {
  public readonly events: Observable<ServerEventDto>;
  private readonly socket: WebSocket;

  constructor(url: URL) {
    this.socket = new WebSocket(url);

    const messages = fromEvent<MessageEvent>(this.socket, 'message').pipe(
      map(({ data }) => this.parse(data)),
      filter((event) => event !== null),
    );
    const closing = fromEvent<CloseEvent>(this.socket, 'close').pipe(
      map(({ code }): never => {
        throw this.closeError(code);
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
      return serverEventSchema.parse(JSON.parse(String(data)));
    } catch {
      return null;
    }
  }

  private closeError(code: number): Error {
    switch (code) {
      case MachineCloseCode.Unpaired:
        return new MachineUnpaired();
      case MachineCloseCode.ConnectedElsewhere:
        return new MachineConnectedElsewhere();
      case MachineCloseCode.UnsupportedProtocol:
        return new ConnectionLost(
          'This version of Murr does not match the server, update it',
        );
      default:
        return new ConnectionLost();
    }
  }
}
