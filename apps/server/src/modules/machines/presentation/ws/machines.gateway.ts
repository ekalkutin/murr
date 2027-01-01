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
  authenticateMachineSchema,
  DaemonEvent,
  MachineCloseCode,
  MachineHeartbeat,
  MachinesApi,
  ServerEvent,
  type ServerEventDto,
} from '@murr/contracts/server/machines';

import { Public } from '../../../../shared/http/index.js';
import {
  DisconnectReason,
  type MachineConnection,
} from '../../application/ports/index.js';
import {
  ConnectMachineUseCase,
  DisconnectMachineUseCase,
  MarkMachineSeenUseCase,
  UnpairCurrentMachineUseCase,
} from '../../application/use-cases/index.js';
import { MachineId } from '../../domain/value-objects/index.js';

import { CloseOnErrorFilter } from './filters/index.js';

const closeCodes: Record<DisconnectReason, number> = {
  [DisconnectReason.Unpaired]: MachineCloseCode.Unpaired,
  [DisconnectReason.ConnectedElsewhere]: MachineCloseCode.ConnectedElsewhere,
};

type SocketState = {
  readonly nonce: string;
  readonly silenceTimer: NodeJS.Timeout;
  /** Есть только у подтверждённого соединения. */
  machineId?: MachineId;
};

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
    private readonly unpairCurrentMachine: UnpairCurrentMachineUseCase,
    private readonly disconnectMachine: DisconnectMachineUseCase,
  ) {}

  public handleConnection(socket: WebSocket): void {
    const nonce = randomBytes(32).toString('base64');
    const silenceTimer = setTimeout(
      () => socket.terminate(),
      MachineHeartbeat.silenceLimitMs,
    );
    this.states.set(socket, { nonce, silenceTimer });

    const challenge: ServerEventDto = {
      event: ServerEvent.Challenge,
      data: { nonce },
    };
    socket.send(JSON.stringify(challenge));
  }

  public handleDisconnect(socket: WebSocket): void {
    clearTimeout(this.states.get(socket)?.silenceTimer);
  }

  @SubscribeMessage(DaemonEvent.Authenticate)
  public async authenticate(
    @ConnectedSocket() socket: WebSocket,
    @MessageBody() body: unknown,
  ): Promise<ServerEventDto | undefined> {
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

    const id = new MachineId(credentials.data.machineId);
    const connection: MachineConnection = {
      isOpen: () => socket.readyState === WebSocket.OPEN,
      close: (reason) => socket.close(closeCodes[reason]),
    };
    socket.once('close', () => this.disconnectMachine.execute(id, connection));

    const isConnected = await this.connectMachine.execute({
      id,
      nonce: state.nonce,
      signature: credentials.data.signature,
      connection,
    });
    if (!isConnected) {
      socket.close(MachineCloseCode.Unpaired);
      return;
    }

    state.machineId = id;
    state.silenceTimer.refresh();
    return { event: ServerEvent.Authenticated };
  }

  @SubscribeMessage(DaemonEvent.Ping)
  public ping(@ConnectedSocket() socket: WebSocket): ServerEventDto {
    const state = this.states.get(socket);
    if (state) this.keepAlive(state);

    return { event: ServerEvent.Pong };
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
