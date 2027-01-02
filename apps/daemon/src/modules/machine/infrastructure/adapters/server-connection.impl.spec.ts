import { createPublicKey, verify } from 'node:crypto';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';

import { Logger } from '@nestjs/common';
import {
  BehaviorSubject,
  ReplaySubject,
  Subject,
  type Subscription,
} from 'rxjs';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { WebSocketServer, type WebSocket as ServerSideSocket } from 'ws';

import {
  LINK_PROTOCOL_VERSION,
  LinkRefusal,
  type LinkAnswerDto,
} from '@murr/contracts/daemon/links';
import { PermissionMode } from '@murr/contracts/server/agents';
import {
  DaemonEvent,
  daemonEventSchema,
  MACHINE_UNPAIRED_REASON,
  machineAuthenticationText,
  MachineCloseCode,
  MachineUpdateStatus,
  RuntimeKind,
  RuntimeStatus,
  ServerEvent,
  type OfferAgentsDto,
  type ReportedRuntimeDto,
  type ServerEventDto,
} from '@murr/contracts/server/machines';

import { outgoingAddress } from '../../../../shared/outgoing-address.js';
import {
  MachineConnectedElsewhere,
  MachineUnpaired,
} from '../../application/exceptions/index.js';
import type { ConnectOptions } from '../../application/ports/index.js';
import { Machine } from '../../domain/entities/index.js';
import { MachineKey } from '../../domain/value-objects/index.js';
import { ConnectionLost } from '../connection/connection-lost.exception.js';

import { ServerConnectionImpl } from './server-connection.impl.js';

vi.mock('../../../../shared/outgoing-address.js');

let server: WebSocketServer;
let machine: Machine;
let subscription: Subscription | undefined;
const updateStatus = new BehaviorSubject<MachineUpdateStatus | null>(null);
const onUnsupportedProtocol = vi.fn<() => void>();
const onUpdateRuntime = vi.fn<(kind: RuntimeKind) => void>();
let runtimes: ReplaySubject<ReportedRuntimeDto[]>;

beforeEach(async () => {
  Logger.overrideLogger(false);
  vi.mocked(outgoingAddress).mockResolvedValue('192.168.1.2');
  updateStatus.next(null);
  runtimes = new ReplaySubject(1);
  onUnsupportedProtocol.mockReset();
  onUpdateRuntime.mockReset();
  server = new WebSocketServer({ port: 0, path: '/api/machines/connect' });
  await once(server, 'listening');

  const { port } = server.address() as AddressInfo;
  machine = new Machine({
    id: crypto.randomUUID(),
    name: 'home-pc',
    serverUrl: `http://localhost:${port}`,
    key: MachineKey.generate(),
    accountId: null,
  });
});

afterEach(() => {
  subscription?.unsubscribe();
  vi.useRealTimers();
  for (const client of server.clients) client.terminate();
  server.close();
});

const onAgents = vi.fn<ConnectOptions['onAgents']>();
const deletedAgents = new Subject<string>();
const offers = new Subject<OfferAgentsDto>();
const onAgentsSettled = vi.fn<ConnectOptions['onAgentsSettled']>();
const onCancelRuntimeUpdate = vi.fn<ConnectOptions['onCancelRuntimeUpdate']>();

const onDevices = vi.fn<ConnectOptions['onDevices']>();
const answerLink = vi.fn<ConnectOptions['answerLink']>();

const options = () => ({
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
});

const connect = async () => {
  const onOnline = vi.fn<() => void>();
  const onError = vi.fn<(error: unknown) => void>();
  subscription = new ServerConnectionImpl()
    .connect(machine, options())
    .subscribe({ next: onOnline, error: onError });
  const [socket] = (await once(server, 'connection')) as [ServerSideSocket];

  return { onError, onOnline, socket };
};

const send = (socket: ServerSideSocket, event: ServerEventDto) =>
  socket.send(JSON.stringify(event));

const createAgent = (instructions: string) => ({
  id: crypto.randomUUID(),
  name: 'Kitty',
  description: '',
  instructions,
  permissionMode: PermissionMode.Ask,
  folders: [],
  runtimeKind: RuntimeKind.Codex,
  avatar: null,
});

const receive = async (socket: ServerSideSocket) => {
  const [data] = await once(socket, 'message');
  return daemonEventSchema.parse(JSON.parse(String(data)));
};

it('signs the challenge with the machine key', async () => {
  const { socket } = await connect();
  const answer = receive(socket);
  send(socket, { event: ServerEvent.Challenge, data: { nonce: 'nonce' } });

  const event = await answer;
  if (event.event !== DaemonEvent.Authenticate) throw new Error(event.event);

  expect(event.data.machineId).toBe(machine.id);
  const publicKey = createPublicKey({
    key: Buffer.from(machine.key.publicKey, 'base64'),
    format: 'der',
    type: 'spki',
  });
  expect(
    verify(
      null,
      Buffer.from(machineAuthenticationText(machine.id, 'nonce')),
      publicKey,
      Buffer.from(event.data.signature, 'base64'),
    ),
  ).toBe(true);
});

it('is online only after the server accepts the machine', async () => {
  const { onOnline, socket } = await connect();
  expect(onOnline).not.toHaveBeenCalled();

  send(socket, { event: ServerEvent.Authenticated });

  await vi.waitFor(() => expect(onOnline).toHaveBeenCalledOnce());
});

it('ignores events it does not know', async () => {
  const { onOnline, socket } = await connect();
  socket.send('{"event":"from-the-future"}');
  socket.send('not json');
  send(socket, { event: ServerEvent.Authenticated });

  await vi.waitFor(() => expect(onOnline).toHaveBeenCalledOnce());
});

it.each([
  [MachineCloseCode.Unpaired, MACHINE_UNPAIRED_REASON, MachineUnpaired],
  [MachineCloseCode.ConnectedElsewhere, '', MachineConnectedElsewhere],
])(
  'does not reconnect after close code %i',
  async (code, reason, exception) => {
    const { onError, socket } = await connect();
    socket.close(code, reason);

    await vi.waitFor(() =>
      expect(onError).toHaveBeenCalledExactlyOnceWith(expect.any(exception)),
    );
  },
);

it.each([
  ['the server went away', 1001],
  ['a protocol mismatch', MachineCloseCode.UnsupportedProtocol],
  ['the server did not recognize it', MachineCloseCode.Unknown],
  ['an older server did not recognize it', MachineCloseCode.Unpaired],
])('connects again after %s', async (_, code) => {
  const { onError, socket } = await connect();
  const reconnected = once(server, 'connection');
  socket.close(code);

  await reconnected;
  expect(onError).not.toHaveBeenCalled();
});

it('keeps trying while the server is unreachable', async () => {
  const { port } = server.address() as AddressInfo;
  server.close();
  subscription = new ServerConnectionImpl()
    .connect(machine, options())
    .subscribe();
  await new Promise((resolve) => setTimeout(resolve, 100));

  server = new WebSocketServer({ port, path: '/api/machines/connect' });
  await once(server, 'connection');
});

it('takes the devices and answers every link offer with its own answer', async () => {
  const { socket } = await connect();
  send(socket, { event: ServerEvent.Authenticated });
  const devices = { publicKeys: ['AAAA'], revokedDeviceIds: [] };
  send(socket, { event: ServerEvent.Devices, data: devices });
  await vi.waitFor(() => expect(onDevices).toHaveBeenCalledWith(devices));

  const slow = Promise.withResolvers<LinkAnswerDto>();
  const refusal: LinkAnswerDto = {
    status: 'refused',
    reason: LinkRefusal.DeviceUnknown,
    protocolVersion: LINK_PROTOCOL_VERSION,
  };
  answerLink.mockReturnValueOnce(slow.promise).mockResolvedValue(refusal);
  const offer = {
    protocolVersion: LINK_PROTOCOL_VERSION,
    sessionId: crypto.randomUUID(),
    deviceId: 'd'.repeat(43),
    sdp: 'v=0',
  };
  const [first, second] = [crypto.randomUUID(), crypto.randomUUID()];
  const answer = receive(socket);
  for (const requestId of [first, second])
    send(socket, { event: ServerEvent.OpenLink, data: { requestId, offer } });

  expect(await answer).toEqual({
    event: DaemonEvent.AnswerLink,
    data: { requestId: second, answer: refusal },
  });
  const late = receive(socket);
  slow.resolve(refusal);
  expect(await late).toMatchObject({ data: { requestId: first } });
});

it('takes the agents from the server and tells when one is gone', async () => {
  const { socket } = await connect();
  send(socket, { event: ServerEvent.Authenticated });
  const agentId = crypto.randomUUID();
  const agents = {
    agents: [],
    deletedAgentIds: [agentId],
    projectFolders: [],
    accountId: crypto.randomUUID(),
  };
  send(socket, { event: ServerEvent.Agents, data: agents });
  await vi.waitFor(() => expect(onAgents).toHaveBeenCalledWith(agents));

  const confirmation = receive(socket);
  deletedAgents.next(agentId);

  expect(await confirmation).toEqual({
    event: DaemonEvent.ConfirmAgentDeleted,
    data: { agentId },
  });
});

it('offers lost agents only after the runtimes they need', async () => {
  const { socket } = await connect();
  const received: string[] = [];
  socket.on('message', (data) =>
    received.push(daemonEventSchema.parse(JSON.parse(String(data))).event),
  );
  send(socket, { event: ServerEvent.Authenticated });
  await vi.waitFor(() => expect(offers.observed).toBe(true));

  offers.next({ accountId: crypto.randomUUID(), agents: [createAgent('')] });
  runtimes.next([]);

  await vi.waitFor(() =>
    expect(received).toEqual([
      DaemonEvent.ReportRuntimes,
      DaemonEvent.OfferAgents,
    ]),
  );
  const agentIds = [crypto.randomUUID()];
  send(socket, { event: ServerEvent.AgentsSettled, data: { agentIds } });
  await vi.waitFor(() =>
    expect(onAgentsSettled).toHaveBeenCalledExactlyOnceWith(agentIds),
  );
});

it('offers many lost agents in parts the server can take', async () => {
  const agents = Array.from({ length: 30 }, () =>
    createAgent('ж'.repeat(20_000)),
  );
  const offer = {
    accountId: crypto.randomUUID(),
    agents: [createAgent('ж'.repeat(600_000)), ...agents],
  };
  const { socket } = await connect();
  const received: string[][] = [];
  socket.on('message', (data: Buffer) => {
    const event = daemonEventSchema.parse(JSON.parse(String(data)));
    if (event.event !== DaemonEvent.OfferAgents) return;
    expect(data.length).toBeLessThan(600 * 1024);
    const agentIds = event.data.agents.map(({ id }) => id);
    received.push(agentIds);
    // Так отвечает сервер: сначала новый список, из-за него предложение повторится.
    offers.next(offer);
    send(socket, { event: ServerEvent.AgentsSettled, data: { agentIds } });
  });
  runtimes.next([]);
  send(socket, { event: ServerEvent.Authenticated });
  await vi.waitFor(() => expect(offers.observed).toBe(true));

  offers.next(offer);

  await vi.waitFor(() => expect(received.flat()).toHaveLength(agents.length));
  expect(received.flat()).toEqual(agents.map(({ id }) => id));
  expect(received.length).toBeGreaterThan(1);
});

it('passes on that the user cancelled an update', async () => {
  const { socket } = await connect();
  send(socket, { event: ServerEvent.Authenticated });
  const kind = RuntimeKind.Codex;
  send(socket, { event: ServerEvent.CancelRuntimeUpdate, data: { kind } });

  await vi.waitFor(() =>
    expect(onCancelRuntimeUpdate).toHaveBeenCalledExactlyOnceWith(kind),
  );
  expect(onUpdateRuntime).not.toHaveBeenCalled();
});

it('asks for an update after a protocol mismatch', async () => {
  const { socket } = await connect();
  const reconnected = once(server, 'connection');
  socket.close(MachineCloseCode.UnsupportedProtocol);

  const [next] = (await reconnected) as [ServerSideSocket];
  expect(onUnsupportedProtocol).toHaveBeenCalledOnce();

  updateStatus.next(MachineUpdateStatus.Updating);
  next.close(MachineCloseCode.UnsupportedProtocol);
  const [last] = (await once(server, 'connection')) as [ServerSideSocket];
  const answer = receive(last);
  send(last, { event: ServerEvent.Challenge, data: { nonce: 'nonce' } });

  expect(await answer).toMatchObject({
    data: { version: 'dev', updateStatus: MachineUpdateStatus.Updating },
  });
});

it('tells the server when an update starts', async () => {
  const { onOnline, socket } = await connect();
  send(socket, { event: ServerEvent.Authenticated });
  await vi.waitFor(() => expect(onOnline).toHaveBeenCalledOnce());

  const report = receive(socket);
  updateStatus.next(MachineUpdateStatus.Updating);

  expect(await report).toEqual({
    event: DaemonEvent.ReportUpdate,
    data: { status: MachineUpdateStatus.Updating },
  });
});

it('tells the server about the runtimes after every connection', async () => {
  const reported: ReportedRuntimeDto[] = [
    {
      kind: RuntimeKind.Codex,
      status: RuntimeStatus.Ready,
      version: '1.0.0',
      availableVersion: null,
      updateStatus: null,
    },
  ];
  const expected = {
    event: DaemonEvent.ReportRuntimes,
    data: { runtimes: reported },
  };
  runtimes.next(reported);

  const { socket } = await connect();
  const first = receive(socket);
  send(socket, { event: ServerEvent.Authenticated });
  expect(await first).toEqual(expected);

  const reconnected = once(server, 'connection');
  socket.close(1001);
  const [next] = (await reconnected) as [ServerSideSocket];
  const second = receive(next);
  send(next, { event: ServerEvent.Authenticated });
  expect(await second).toEqual(expected);
});

it('passes on the request to update a runtime', async () => {
  const { onOnline, socket } = await connect();
  send(socket, { event: ServerEvent.Authenticated });
  await vi.waitFor(() => expect(onOnline).toHaveBeenCalledOnce());

  send(socket, {
    event: ServerEvent.UpdateRuntime,
    data: { kind: RuntimeKind.Codex },
  });

  await vi.waitFor(() =>
    expect(onUpdateRuntime).toHaveBeenCalledExactlyOnceWith(RuntimeKind.Codex),
  );
});

it('closes the connection when unsubscribed', async () => {
  const { onError, socket } = await connect();
  const closed = once(socket, 'close');
  subscription?.unsubscribe();

  await closed;
  expect(onError).not.toHaveBeenCalled();
});

it('pings the server and reconnects when it stays silent', async () => {
  vi.useFakeTimers({
    toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'],
  });
  const { onOnline, socket } = await connect();
  send(socket, { event: ServerEvent.Authenticated });
  while (!onOnline.mock.calls.length) await new Promise(setImmediate);

  const ping = receive(socket);
  await vi.advanceTimersByTimeAsync(30_000);
  expect(await ping).toEqual({ event: DaemonEvent.Ping });

  const reconnected = once(server, 'connection');
  await vi.advanceTimersByTimeAsync(15_000 + 1000);
  await reconnected;
});

it('connects again as soon as the machine gets another address', async () => {
  vi.useFakeTimers({
    toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'],
  });
  const { onOnline, socket } = await connect();
  send(socket, { event: ServerEvent.Authenticated });
  while (!onOnline.mock.calls.length) await new Promise(setImmediate);
  const onConnection = vi.fn<() => void>();
  server.on('connection', onConnection);

  vi.mocked(outgoingAddress).mockResolvedValueOnce(null);
  await vi.advanceTimersByTimeAsync(9_000);
  expect(onConnection).not.toHaveBeenCalled();

  const reconnected = once(server, 'connection');
  vi.mocked(outgoingAddress).mockResolvedValue('100.100.1.2');
  await vi.advanceTimersByTimeAsync(3_000 + 1_000);
  await reconnected;
});

it('unpairs a machine once the server accepts it', async () => {
  const unpairing = new ServerConnectionImpl().unpair(machine);
  const [socket] = (await once(server, 'connection')) as [ServerSideSocket];
  const request = receive(socket);
  send(socket, { event: ServerEvent.Authenticated });

  expect(await request).toEqual({ event: DaemonEvent.Unpair });
  socket.close(MachineCloseCode.Unpaired);
  await expect(unpairing).resolves.toBeUndefined();
});

it('does not retry when unpairing fails', async () => {
  const unpairing = new ServerConnectionImpl().unpair(machine);
  const [socket] = (await once(server, 'connection')) as [ServerSideSocket];
  socket.close(1001);

  await expect(unpairing).rejects.toThrow(ConnectionLost);
});
