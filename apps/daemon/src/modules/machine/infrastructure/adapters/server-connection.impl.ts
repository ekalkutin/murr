import { Injectable, Logger } from '@nestjs/common';
import {
  catchError,
  combineLatest,
  concatMap,
  defer,
  EMPTY,
  exhaustMap,
  filter,
  first,
  from,
  ignoreElements,
  interval,
  lastValueFrom,
  merge,
  mergeMap,
  Observable,
  of,
  pairwise,
  skipWhile,
  take,
  tap,
  throwError,
  timeout,
  timer,
} from 'rxjs';

import {
  DaemonEvent,
  MACHINE_PROTOCOL_VERSION,
  MachineHeartbeat,
  MachinesApi,
  ServerEvent,
  type MachineUpdateStatus,
  type OfferAgentsDto,
  type ReportedRuntimeDto,
  type ServerEventDto,
} from '@murr/contracts/server/machines';

import { MURR_VERSION } from '../../../../shared/murr-version.js';
import { outgoingAddress } from '../../../../shared/outgoing-address.js';
import { MachineUnpaired } from '../../application/exceptions/index.js';
import {
  ServerConnection,
  type ConnectOptions,
} from '../../application/ports/index.js';
import type { Machine } from '../../domain/entities/index.js';
import { ConnectionLost } from '../connection/connection-lost.exception.js';
import { MachineUnknown } from '../connection/machine-unknown.exception.js';
import { reconnect } from '../connection/reconnect.js';
import { ServerSocket } from '../connection/server-socket.js';
import { webSocketUrl } from '../connection/server-url.js';
import { splitOffer } from '../connection/split-offer.js';
import { UnsupportedProtocol } from '../connection/unsupported-protocol.exception.js';

const UNPAIR_TIMEOUT_MS = 15_000;
const NETWORK_CHECK_MS = 3_000;

/** Что делать, когда сервер подтвердил машину. */
type OnAuthenticated = (socket: ServerSocket) => Observable<void>;

@Injectable()
export class ServerConnectionImpl extends ServerConnection {
  private readonly logger = new Logger('Connection');

  public override connect(
    machine: Machine,
    {
      updateStatus,
      runtimes,
      onAgents,
      deletedAgents,
      offers,
      onAgentsSettled,
      onUpdateRuntime,
      onCancelRuntimeUpdate,
      onDevices,
      answerLink,
      onUnsupportedProtocol,
    }: ConnectOptions,
  ): Observable<void> {
    return defer(() => {
      const reported = updateStatus.value;
      const changes = updateStatus.pipe(
        skipWhile((status) => status === reported),
      );

      return this.connectOnce(machine, reported, (socket) =>
        merge(
          of(undefined),
          this.sendPings(socket),
          this.watchNetwork(),
          this.reportUpdates(socket, changes),
          this.reportRuntimes(socket, runtimes),
          this.confirmDeletions(socket, deletedAgents),
          this.offerAgents(socket, runtimes, offers),
          this.receiveCommands(socket, {
            onAgents,
            onAgentsSettled,
            onUpdateRuntime,
            onCancelRuntimeUpdate,
            onDevices,
          }),
          this.answerLinks(socket, answerLink),
        ),
      );
    }).pipe(
      tap({
        next: () =>
          this.logger.log(
            `"${machine.name}" is online at ${machine.serverUrl}`,
          ),
        error: (error: unknown) => {
          if (error instanceof UnsupportedProtocol) onUnsupportedProtocol();
        },
      }),
      reconnect((delayMs, reason) =>
        this.logger.warn(
          `${reason}, retrying in ${(delayMs / 1000).toFixed(1)} s`,
        ),
      ),
    );
  }

  public override async unpair(machine: Machine): Promise<void> {
    const unpairing = this.connectOnce(machine, null, (socket) => {
      socket.send({ event: DaemonEvent.Unpair });
      return EMPTY;
    }).pipe(
      timeout(UNPAIR_TIMEOUT_MS),
      catchError((error: unknown) => {
        const isGone =
          error instanceof MachineUnpaired || error instanceof MachineUnknown;
        if (isGone) return EMPTY;
        throw error;
      }),
    );

    await lastValueFrom(unpairing, { defaultValue: undefined });
  }

  private connectOnce(
    machine: Machine,
    updateStatus: MachineUpdateStatus | null,
    onAuthenticated: OnAuthenticated,
  ): Observable<void> {
    return new Observable((subscriber) => {
      const socket = new ServerSocket(
        webSocketUrl(machine.serverUrl, MachinesApi.Connect),
      );
      subscriber.add(() => socket.close());

      socket.events
        .pipe(
          timeout({
            each: MachineHeartbeat.silenceLimitMs,
            with: () => throwError(() => new ConnectionLost()),
          }),
          mergeMap((event) =>
            this.handle(event, socket, machine, updateStatus, onAuthenticated),
          ),
        )
        .subscribe(subscriber);
    });
  }

  private handle(
    event: ServerEventDto,
    socket: ServerSocket,
    machine: Machine,
    updateStatus: MachineUpdateStatus | null,
    onAuthenticated: OnAuthenticated,
  ): Observable<void> {
    switch (event.event) {
      case ServerEvent.Challenge:
        socket.send({
          event: DaemonEvent.Authenticate,
          data: {
            protocolVersion: MACHINE_PROTOCOL_VERSION,
            machineId: machine.id,
            signature: machine.answerChallenge(event.data.nonce),
            version: MURR_VERSION,
            updateStatus,
          },
        });
        return EMPTY;
      case ServerEvent.Authenticated:
        return onAuthenticated(socket);
      // Их слушает receiveCommands().
      case ServerEvent.Agents:
      case ServerEvent.AgentsSettled:
      case ServerEvent.CancelRuntimeUpdate:
      case ServerEvent.UpdateRuntime:
      case ServerEvent.Devices:
      // А это answerLinks().
      case ServerEvent.OpenLink:
      case ServerEvent.Pong:
        return EMPTY;
    }
  }

  private reportUpdates(
    socket: ServerSocket,
    changes: Observable<MachineUpdateStatus | null>,
  ): Observable<never> {
    return changes.pipe(
      tap((status) =>
        socket.send({ event: DaemonEvent.ReportUpdate, data: { status } }),
      ),
      ignoreElements(),
    );
  }

  private reportRuntimes(
    socket: ServerSocket,
    changes: Observable<ReportedRuntimeDto[]>,
  ): Observable<never> {
    return changes.pipe(
      tap((runtimes) =>
        socket.send({ event: DaemonEvent.ReportRuntimes, data: { runtimes } }),
      ),
      ignoreElements(),
    );
  }

  private confirmDeletions(
    socket: ServerSocket,
    deletedAgents: Observable<string>,
  ): Observable<never> {
    return deletedAgents.pipe(
      tap((agentId) =>
        socket.send({
          event: DaemonEvent.ConfirmAgentDeleted,
          data: { agentId },
        }),
      ),
      ignoreElements(),
    );
  }

  /**
   * Без runtimes машины сервер вернуть агентов не сможет, поэтому ждёт их. После
   * каждой части сервер присылает новый список. Остальные части уже на очереди,
   * и предлагать их из-за него заново не нужно.
   */
  private offerAgents(
    socket: ServerSocket,
    runtimes: Observable<ReportedRuntimeDto[]>,
    offers: Observable<OfferAgentsDto>,
  ): Observable<never> {
    return combineLatest([offers, runtimes.pipe(take(1))]).pipe(
      exhaustMap(([offer]) => {
        const { parts, oversized } = splitOffer(offer);
        for (const { id } of oversized)
          this.logger.warn(`Agent ${id} is too large to be brought back`);
        return from(parts).pipe(concatMap((part) => this.offer(socket, part)));
      }),
    );
  }

  /** Заканчивается, когда сервер ответил. */
  private offer(socket: ServerSocket, data: OfferAgentsDto): Observable<never> {
    return defer(() => {
      socket.send({ event: DaemonEvent.OfferAgents, data });
      return socket.events.pipe(
        first(({ event }) => event === ServerEvent.AgentsSettled),
        ignoreElements(),
      );
    });
  }

  private receiveCommands(
    socket: ServerSocket,
    {
      onAgents,
      onAgentsSettled,
      onUpdateRuntime,
      onCancelRuntimeUpdate,
      onDevices,
    }: Pick<
      ConnectOptions,
      | 'onAgents'
      | 'onAgentsSettled'
      | 'onUpdateRuntime'
      | 'onCancelRuntimeUpdate'
      | 'onDevices'
    >,
  ): Observable<never> {
    return socket.events.pipe(
      tap((event) => {
        if (event.event === ServerEvent.Agents) onAgents(event.data);
        if (event.event === ServerEvent.AgentsSettled)
          onAgentsSettled(event.data.agentIds);
        if (event.event === ServerEvent.UpdateRuntime)
          onUpdateRuntime(event.data.kind);
        if (event.event === ServerEvent.CancelRuntimeUpdate)
          onCancelRuntimeUpdate(event.data.kind);
        if (event.event === ServerEvent.Devices) onDevices(event.data);
      }),
      ignoreElements(),
    );
  }

  private answerLinks(
    socket: ServerSocket,
    answerLink: ConnectOptions['answerLink'],
  ): Observable<never> {
    return socket.events.pipe(
      filter((event) => event.event === ServerEvent.OpenLink),
      // Устройства не ждут друг друга.
      mergeMap(async ({ data: { requestId, offer } }) =>
        socket.send({
          event: DaemonEvent.AnswerLink,
          data: { requestId, answer: await answerLink(offer) },
        }),
      ),
      ignoreElements(),
    );
  }

  private sendPings(socket: ServerSocket): Observable<never> {
    return interval(MachineHeartbeat.pingIntervalMs).pipe(
      tap(() => socket.send({ event: DaemonEvent.Ping })),
      ignoreElements(),
    );
  }

  /**
   * После смены сети или включения VPN прежнее соединение молчит, а закрылось бы
   * только через `silenceLimitMs`. Всё это время до машины не дозвониться.
   */
  private watchNetwork(): Observable<never> {
    return timer(0, NETWORK_CHECK_MS).pipe(
      exhaustMap(outgoingAddress),
      // Без сети подождём: она может вернуться прежней.
      filter((address) => address !== null),
      pairwise(),
      tap(([previous, current]) => {
        if (previous !== current)
          throw new ConnectionLost('The network has changed');
      }),
      ignoreElements(),
    );
  }
}
