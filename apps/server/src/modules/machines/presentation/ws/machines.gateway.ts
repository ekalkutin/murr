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

import {
  authenticateMachineSchema,
  DaemonEvent,
  MachineCloseCode,
  MachineHeartbeat,
  MachinesApi,
  ServerEvent,
  type ServerEventDto,
} from '@murr/contracts/server/machines';

import { API_PREFIX, Public } from '../../../../shared/http/index.js';
import { MachineConnections } from '../../application/ports/index.js';
import {
  AuthenticateMachineUseCase,
  MarkMachineSeenUseCase,
  UnpairCurrentMachineUseCase,
} from '../../application/use-cases/index.js';
import { MachineId } from '../../domain/value-objects/index.js';

import { CloseOnErrorFilter } from './filters/index.js';

type Session = {
  readonly nonce: string;
  readonly silenceTimer: NodeJS.Timeout;
  /** Есть только у подтверждённого соединения. */
  machineId?: MachineId;
};

/** Машина в сети, пока её daemon держит здесь подтверждённое соединение. */
@Public()
@UseFilters(CloseOnErrorFilter)
@WebSocketGateway({ path: `/${API_PREFIX}${MachinesApi.Connect}` })
export class MachinesGateway
  implements OnGatewayConnection<WebSocket>, OnGatewayDisconnect<WebSocket>
{
  private readonly logger = new Logger(MachinesGateway.name);
  private readonly sessions = new WeakMap<WebSocket, Session>();

  constructor(
    private readonly authenticateMachine: AuthenticateMachineUseCase,
    private readonly markMachineSeen: MarkMachineSeenUseCase,
    private readonly unpairCurrentMachine: UnpairCurrentMachineUseCase,
    private readonly connections: MachineConnections,
  ) {}

  public handleConnection(socket: WebSocket): void {
    const nonce = randomBytes(32).toString('base64');
    const silenceTimer = setTimeout(
      () => socket.terminate(),
      MachineHeartbeat.silenceLimitMs,
    );
    this.sessions.set(socket, { nonce, silenceTimer });

    const challenge: ServerEventDto = {
      event: ServerEvent.Challenge,
      data: { nonce },
    };
    socket.send(JSON.stringify(challenge));
  }

  public handleDisconnect(socket: WebSocket): void {
    clearTimeout(this.sessions.get(socket)?.silenceTimer);
  }

  @SubscribeMessage(DaemonEvent.Authenticate)
  public async authenticate(
    @ConnectedSocket() socket: WebSocket,
    @MessageBody() body: unknown,
  ): Promise<ServerEventDto | undefined> {
    const session = this.sessions.get(socket);
    const credentials = authenticateMachineSchema.safeParse(body);
    if (!session || !credentials.success) {
      socket.close();
      return;
    }

    const id = new MachineId(credentials.data.machineId);
    const isAuthentic = await this.authenticateMachine.execute({
      id,
      nonce: session.nonce,
      signature: credentials.data.signature,
    });
    if (!isAuthentic) {
      socket.close(MachineCloseCode.Unpaired);
      return;
    }
    // Пока шла проверка, соединение могло закрыться.
    if (socket.readyState !== WebSocket.OPEN) return;

    this.connections.add(id, socket);
    socket.once('close', () => this.connections.remove(id, socket));
    session.machineId = id;
    this.keepAlive(session);
    return { event: ServerEvent.Authenticated };
  }

  @SubscribeMessage(DaemonEvent.Ping)
  public ping(@ConnectedSocket() socket: WebSocket): ServerEventDto {
    const session = this.sessions.get(socket);
    if (session) this.keepAlive(session);

    return { event: ServerEvent.Pong };
  }

  @SubscribeMessage(DaemonEvent.Unpair)
  public async unpair(@ConnectedSocket() socket: WebSocket): Promise<void> {
    const machineId = this.sessions.get(socket)?.machineId;
    if (!machineId) {
      socket.close();
      return;
    }

    await this.unpairCurrentMachine.execute(machineId);
  }

  private keepAlive({ machineId, silenceTimer }: Session): void {
    if (!machineId) return;

    silenceTimer.refresh();
    // Машина остаётся в сети, даже если время не записалось.
    this.markMachineSeen
      .execute(machineId)
      .catch((error: unknown) => this.logger.error(error));
  }
}
