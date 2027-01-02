import { randomBytes } from 'node:crypto';

import { Logger, UseFilters } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  type OnGatewayConnection,
  type OnGatewayDisconnect,
} from '@nestjs/websockets';
import { WebSocket } from 'ws';

import { API_PREFIX } from '@murr/contracts/server/address';
import {
  answerLinkSchema,
  authenticateMachineSchema,
  confirmAgentDeletedSchema,
  DaemonEvent,
  MACHINE_UNPAIRED_REASON,
  MachineCloseCode,
  MachineHeartbeat,
  MachinesApi,
  offerAgentsSchema,
  reportRuntimesSchema,
  reportUpdateSchema,
  ServerEvent,
  type ServerEventDto,
} from '@murr/contracts/server/machines';

import { Public } from '../../../../shared/http/index.js';
import { MachineAgentsChannel } from '../../application/machine-agents-channel.js';
import { MachineLinksChannel } from '../../application/machine-links-channel.js';
import {
  DisconnectReason,
  type MachineConnection,
} from '../../application/ports/index.js';
import {
  ConnectMachineUseCase,
  ConnectResult,
  DisconnectMachineUseCase,
  MarkMachineSeenUseCase,
  ReportMachineRuntimesUseCase,
  ReportMachineUpdateUseCase,
  UnpairCurrentMachineUseCase,
} from '../../application/use-cases/index.js';
import { MachineId } from '../../domain/value-objects/index.js';

import { CloseOnErrorFilter } from './filters/index.js';

type CloseArguments = [code?: number, reason?: string];

const UNPAIRED: CloseArguments = [
  MachineCloseCode.Unpaired,
  MACHINE_UNPAIRED_REASON,
];

const closings: Record<DisconnectReason, CloseArguments> = {
  [DisconnectReason.Unpaired]: UNPAIRED,
  [DisconnectReason.ConnectedElsewhere]: [MachineCloseCode.ConnectedElsewhere],
  [DisconnectReason.Unknown]: [MachineCloseCode.Unknown],
};

const refusals: Record<
  Exclude<ConnectResult, typeof ConnectResult.Connected>,
  CloseArguments
> = {
  [ConnectResult.Unpaired]: UNPAIRED,
  [ConnectResult.Unknown]: [MachineCloseCode.Unknown],
  [ConnectResult.UnsupportedProtocol]: [MachineCloseCode.UnsupportedProtocol],
  [ConnectResult.Closed]: [],
};

type SocketState = {
  readonly nonce: string;
  readonly silenceTimer: NodeJS.Timeout;
  /** Есть только у подтверждённого соединения. */
  machineId?: MachineId;
  connection?: MachineConnection;
  /** Завершается, когда обработаны все полученные списки runtime. */
  runtimesSaved: Promise<void>;
};

const send = (socket: WebSocket, event: ServerEventDto): void =>
  socket.send(JSON.stringify(event));

/** Машина в сети, пока её daemon держит здесь подтверждённое соединение. */
@Public()
@UseFilters(CloseOnErrorFilter)
@WebSocketGateway({ path: `${API_PREFIX}${MachinesApi.Connect}` })
export class MachinesGateway
  implements OnGatewayConnection<WebSocket>, OnGatewayDisconnect<WebSocket>
{
  private readonly logger = new Logger(MachinesGateway.name);
  private readonly states = new WeakMap<WebSocket, SocketState>();

  constructor(
    private readonly connectMachine: ConnectMachineUseCase,
    private readonly markMachineSeen: MarkMachineSeenUseCase,
    private readonly reportMachineUpdate: ReportMachineUpdateUseCase,
    private readonly reportMachineRuntimes: ReportMachineRuntimesUseCase,
    private readonly unpairCurrentMachine: UnpairCurrentMachineUseCase,
    private readonly disconnectMachine: DisconnectMachineUseCase,
    private readonly agents: MachineAgentsChannel,
    private readonly links: MachineLinksChannel,
  ) {}

  public handleConnection(socket: WebSocket): void {
    const nonce = randomBytes(32).toString('base64');
    const silenceTimer = setTimeout(
      () => socket.terminate(),
      MachineHeartbeat.silenceLimitMs,
    );
    this.states.set(socket, {
      nonce,
      silenceTimer,
      runtimesSaved: Promise.resolve(),
    });

    send(socket, { event: ServerEvent.Challenge, data: { nonce } });
  }

  public handleDisconnect(socket: WebSocket): void {
    clearTimeout(this.states.get(socket)?.silenceTimer);
  }

  @SubscribeMessage(DaemonEvent.Authenticate)
  public async authenticate(
    @ConnectedSocket() socket: WebSocket,
    @MessageBody() body: unknown,
  ): Promise<void> {
    const state = this.states.get(socket);
    if (!state) {
      socket.close();
      return;
    }

    const credentials = authenticateMachineSchema.safeParse(body);
    if (!credentials.success) {
      socket.close(MachineCloseCode.UnsupportedProtocol);
      return;
    }

    const { machineId, ...rest } = credentials.data;
    const id = new MachineId(machineId);
    const connection: MachineConnection = {
      isOpen: () => socket.readyState === WebSocket.OPEN,
      updateRuntime: (kind) =>
        send(socket, { event: ServerEvent.UpdateRuntime, data: { kind } }),
      sendAgents: (data) => send(socket, { event: ServerEvent.Agents, data }),
      settleAgents: (agentIds) =>
        send(socket, { event: ServerEvent.AgentsSettled, data: { agentIds } }),
      cancelRuntimeUpdate: (kind) =>
        send(socket, {
          event: ServerEvent.CancelRuntimeUpdate,
          data: { kind },
        }),
      sendDevices: (data) => send(socket, { event: ServerEvent.Devices, data }),
      openLink: (requestId, offer) =>
        send(socket, {
          event: ServerEvent.OpenLink,
          data: { requestId, offer },
        }),
      close: (reason) => socket.close(...closings[reason]),
    };
    socket.once('close', () => this.disconnectMachine.execute(id, connection));

    const result = await this.connectMachine.execute({
      ...rest,
      id,
      nonce: state.nonce,
      connection,
    });
    if (result !== ConnectResult.Connected) {
      socket.close(...refusals[result]);
      return;
    }

    state.machineId = id;
    state.connection = connection;
    state.silenceTimer.refresh();
    // До этого события машина ничего другого не слушает.
    send(socket, { event: ServerEvent.Authenticated });
    this.links.connected.next(id);
    this.agents.connected.next(id);
  }

  @SubscribeMessage(DaemonEvent.Ping)
  public ping(@ConnectedSocket() socket: WebSocket): ServerEventDto {
    const state = this.states.get(socket);
    if (state) this.keepAlive(state);

    return { event: ServerEvent.Pong };
  }

  @SubscribeMessage(DaemonEvent.ReportUpdate)
  public async reportUpdate(
    @ConnectedSocket() socket: WebSocket,
    @MessageBody() body: unknown,
  ): Promise<void> {
    const machineId = this.states.get(socket)?.machineId;
    const report = reportUpdateSchema.safeParse(body);
    if (!machineId || !report.success) {
      socket.close();
      return;
    }

    await this.reportMachineUpdate.execute(machineId, report.data.status);
  }

  @SubscribeMessage(DaemonEvent.ReportRuntimes)
  public async reportRuntimes(
    @ConnectedSocket() socket: WebSocket,
    @MessageBody() body: unknown,
  ): Promise<void> {
    const state = this.states.get(socket);
    const report = reportRuntimesSchema.safeParse(body);
    if (!state?.machineId || !state.connection || !report.success) {
      socket.close();
      return;
    }

    const { machineId, connection } = state;
    // Nest обрабатывает сообщения параллельно, и старый список мог бы
    // записаться после нового.
    const saving = state.runtimesSaved.then(() =>
      this.reportMachineRuntimes.execute(
        machineId,
        connection,
        report.data.runtimes,
      ),
    );
    state.runtimesSaved = saving.catch(() => {});
    await saving;
  }

  @SubscribeMessage(DaemonEvent.ConfirmAgentDeleted)
  public confirmAgentDeleted(
    @ConnectedSocket() socket: WebSocket,
    @MessageBody() body: unknown,
  ): void {
    const machineId = this.states.get(socket)?.machineId;
    const confirmation = confirmAgentDeletedSchema.safeParse(body);
    if (!machineId || !confirmation.success) {
      socket.close();
      return;
    }

    this.agents.deleted.next({ machineId, agentId: confirmation.data.agentId });
  }

  @SubscribeMessage(DaemonEvent.OfferAgents)
  public async offerAgents(
    @ConnectedSocket() socket: WebSocket,
    @MessageBody() body: unknown,
  ): Promise<void> {
    const state = this.states.get(socket);
    const offer = offerAgentsSchema.safeParse(body);
    if (!state?.machineId || !offer.success) {
      socket.close();
      return;
    }

    // Агенту нужен runtime, а сервер мог забыть и их.
    await state.runtimesSaved;
    this.agents.offered.next({ machineId: state.machineId, offer: offer.data });
  }

  @SubscribeMessage(DaemonEvent.AnswerLink)
  public answerLink(
    @ConnectedSocket() socket: WebSocket,
    @MessageBody() body: unknown,
  ): void {
    const machineId = this.states.get(socket)?.machineId;
    const answer = answerLinkSchema.safeParse(body);
    if (!machineId || !answer.success) {
      socket.close();
      return;
    }

    this.links.answered.next({ machineId, ...answer.data });
  }

  @SubscribeMessage(DaemonEvent.Unpair)
  public async unpair(@ConnectedSocket() socket: WebSocket): Promise<void> {
    const machineId = this.states.get(socket)?.machineId;
    if (!machineId) {
      socket.close();
      return;
    }

    await this.unpairCurrentMachine.execute(machineId);
  }

  private keepAlive({ machineId, silenceTimer }: SocketState): void {
    if (!machineId) return;

    silenceTimer.refresh();
    // Машина остаётся в сети, даже если время не записалось.
    this.markMachineSeen
      .execute(machineId)
      .catch((error: unknown) => this.logger.error(error));
  }
}
