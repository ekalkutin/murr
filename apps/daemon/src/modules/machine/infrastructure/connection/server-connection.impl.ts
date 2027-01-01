import { Injectable, Logger } from '@nestjs/common';
import {
  EMPTY,
  ignoreElements,
  interval,
  merge,
  mergeMap,
  Observable,
  of,
  tap,
  throwError,
  timeout,
} from 'rxjs';

import {
  DaemonEvent,
  MachinesApi,
  ServerEvent,
  type ServerEventDto,
} from '@murr/contracts/server/machines';

import { ServerConnection } from '../../application/ports/index.js';
import type { Machine } from '../../domain/entities/index.js';
import { webSocketUrl } from '../server-url.js';

import { ConnectionLost } from './connection-lost.exception.js';
import { reconnect } from './reconnect.js';
import { ServerSocket } from './server-socket.js';

const PING_INTERVAL_MS = 30_000;
const SILENCE_LIMIT_MS = 45_000;

@Injectable()
export class ServerConnectionImpl extends ServerConnection {
  private readonly logger = new Logger('Connection');

  public override connect(machine: Machine): Observable<void> {
    return this.connectOnce(machine).pipe(
      tap(() =>
        this.logger.log(`"${machine.name}" is online at ${machine.serverUrl}`),
      ),
      reconnect((delayMs) =>
        this.logger.warn(
          `No connection, retrying in ${(delayMs / 1000).toFixed(1)} s`,
        ),
      ),
    );
  }

  private connectOnce(machine: Machine): Observable<void> {
    return new Observable((subscriber) => {
      const socket = new ServerSocket(
        webSocketUrl(machine.serverUrl, MachinesApi.Connect),
      );
      subscriber.add(() => socket.close());

      socket.events
        .pipe(
          timeout({
            each: SILENCE_LIMIT_MS,
            with: () => throwError(() => new ConnectionLost()),
          }),
          mergeMap((event) => this.handle(event, socket, machine)),
        )
        .subscribe(subscriber);
    });
  }

  private handle(
    event: ServerEventDto,
    socket: ServerSocket,
    machine: Machine,
  ): Observable<void> {
    switch (event.event) {
      case ServerEvent.Challenge:
        socket.send({
          event: DaemonEvent.Authenticate,
          data: {
            machineId: machine.id,
            signature: machine.answerChallenge(event.data.nonce),
          },
        });
        return EMPTY;
      case ServerEvent.Authenticated:
        return merge(of(undefined), this.sendPings(socket));
      case ServerEvent.Pong:
        return EMPTY;
    }
  }

  private sendPings(socket: ServerSocket): Observable<never> {
    return interval(PING_INTERVAL_MS).pipe(
      tap(() => socket.send({ event: DaemonEvent.Ping })),
      ignoreElements(),
    );
  }
}
