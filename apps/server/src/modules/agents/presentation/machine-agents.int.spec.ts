import { generateKeyPairSync, sign, type KeyObject } from 'node:crypto';

import type { INestApplication } from '@nestjs/common';
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';
import { WebSocket } from 'ws';

import { API_PREFIX } from '@murr/contracts/server/address';
import {
  AgentsApi,
  agentSchema,
  AvatarKind,
  PermissionMode,
  type AgentDto,
  type UpdateAgentDto,
} from '@murr/contracts/server/agents';
import { accountSchema, IdentityApi } from '@murr/contracts/server/identity';
import {
  DaemonEvent,
  MACHINE_PROTOCOL_VERSION,
  machineAuthenticationText,
  MachinesApi,
  RuntimeKind,
  RuntimeStatus,
  ServerEvent,
  serverEventSchema,
  type DaemonEventDto,
  type MachineAgentsDto,
} from '@murr/contracts/server/machines';

import { createApp } from '../../../../test/create-app.js';
import { Database } from '../../../shared/database/index.js';
import { UnitOfWork } from '../../../shared/kernel/index.js';

type TestMachine = Readonly<{
  id: string;
  privateKey: KeyObject;
  runtimeId: string;
}>;

let app: INestApplication;
let url: string;
let cookie: string;
let ownerId: string;
const sockets: WebSocket[] = [];

const request = (method: string, path: string, body?: object) =>
  fetch(`${url}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', cookie },
    body: body && JSON.stringify(body),
  });

const addMachine = (): Promise<TestMachine> =>
  app.get(UnitOfWork).run(async () => {
    const { privateKey, publicKey } = generateKeyPairSync('ed25519');
    const { Machine, Runtime } = app.get(Database).writer.orm.machines;
    const { id } = await Machine.create({
      ownerId,
      name: 'home-pc',
      publicKey: publicKey
        .export({ type: 'spki', format: 'der' })
        .toString('base64'),
    });
    const runtime = await Runtime.create({
      machineId: id,
      kind: RuntimeKind.Codex,
      status: RuntimeStatus.Ready,
    });
    return { id, privateKey, runtimeId: runtime.id };
  });

/** Подключается как daemon и собирает списки агентов. */
const connect = ({ id, privateKey }: TestMachine) => {
  const socket = new WebSocket(
    `${url.replace('http', 'ws')}${MachinesApi.Connect}`,
  );
  sockets.push(socket);
  const lists: MachineAgentsDto[] = [];
  const send = (event: DaemonEventDto) => socket.send(JSON.stringify(event));
  socket.on('message', (data) => {
    const event = serverEventSchema.parse(JSON.parse(String(data)));
    if (event.event === ServerEvent.Agents) lists.push(event.data);
    if (event.event !== ServerEvent.Challenge) return;
    const text = machineAuthenticationText(id, event.data.nonce);
    send({
      event: DaemonEvent.Authenticate,
      data: {
        protocolVersion: MACHINE_PROTOCOL_VERSION,
        machineId: id,
        signature: sign(null, Buffer.from(text), privateKey).toString('base64'),
        version: '1.0.0',
        updateStatus: null,
      },
    });
  });
  return { socket, send, latest: () => lists.at(-1) };
};

const createAgent = async (runtimeId: string): Promise<AgentDto> => {
  const response = await request('POST', AgentsApi.Create, {
    name: `agent-${crypto.randomUUID().slice(0, 8)}`,
    description: 'Checks pull requests',
    instructions: 'Be brief.',
    avatar: {
      kind: AvatarKind.Generated,
      shape: 'cercle',
      expression: 'curieux',
      color: 'bleu',
    },
    runtimeId,
  });
  return agentSchema.parse(await response.json());
};

const agentPath = (id: string) => AgentsApi.Update.replace(':agentId', id);

const update = ({ id, ...agent }: AgentDto, changes: Partial<UpdateAgentDto>) =>
  request('PUT', agentPath(id), { ...agent, ...changes });

beforeAll(async () => {
  app = await createApp();
  url = `${await app.getUrl()}${API_PREFIX}`;
  const response = await request('POST', IdentityApi.SignUp, {
    email: 'owner@example.com',
    password: 'correct horse',
  });
  cookie = response.headers.getSetCookie()[0]!.split(';')[0]!;
  ownerId = accountSchema.parse(await response.json()).id;
});

afterEach(() => {
  for (const socket of sockets.splice(0)) socket.close();
});
afterAll(() => app?.close());

it('tells a machine about its agents when it connects and when they change', async () => {
  const machine = await addMachine();
  const agent = await createAgent(machine.runtimeId);
  const daemon = connect(machine);

  await vi.waitFor(() =>
    expect(daemon.latest()).toEqual({
      agents: [
        {
          id: agent.id,
          name: agent.name,
          instructions: 'Be brief.',
          permissionMode: PermissionMode.Ask,
          folders: [],
          runtimeKind: RuntimeKind.Codex,
        },
      ],
      deletedAgentIds: [],
      projectFolders: [],
      accountId: ownerId,
    }),
  );

  await update(agent, {
    folders: ['/home/ann/murr'],
    permissionMode: PermissionMode.Auto,
  });
  await vi.waitFor(() =>
    expect(daemon.latest()?.agents).toMatchObject([
      { folders: ['/home/ann/murr'], permissionMode: PermissionMode.Auto },
    ]),
  );
});

it('does not call an agent deleted when it moves to another machine', async () => {
  const [first, second] = [await addMachine(), await addMachine()];
  const agent = await createAgent(first.runtimeId);
  const [from, to] = [connect(first), connect(second)];
  await vi.waitFor(() => expect(from.latest()?.agents).toHaveLength(1));

  await update(agent, { runtimeId: second.runtimeId });

  await vi.waitFor(() => expect(to.latest()?.agents).toHaveLength(1));
  expect(from.latest()).toMatchObject({ agents: [], deletedAgentIds: [] });
});

it('repeats a deletion until the machine confirms it', async () => {
  const machine = await addMachine();
  const agent = await createAgent(machine.runtimeId);
  await request('DELETE', agentPath(agent.id));

  const offlineBefore = connect(machine);
  await vi.waitFor(() =>
    expect(offlineBefore.latest()).toMatchObject({
      agents: [],
      deletedAgentIds: [agent.id],
    }),
  );
  offlineBefore.socket.close();

  const daemon = connect(machine);
  await vi.waitFor(() =>
    expect(daemon.latest()?.deletedAgentIds).toEqual([agent.id]),
  );
  daemon.send({
    event: DaemonEvent.ConfirmAgentDeleted,
    data: { agentId: agent.id },
  });

  await vi.waitFor(async () => {
    await createAgent(machine.runtimeId);
    expect(daemon.latest()?.agents).not.toEqual([]);
    expect(daemon.latest()?.deletedAgentIds).toEqual([]);
  });
});

it('repeats a deletion to a machine that was unknown at that time', async () => {
  const machine = await addMachine();
  const agent = await createAgent(machine.runtimeId);
  await update(agent, { folders: ['/long/gone'] });
  await request('DELETE', agentPath(agent.id));

  const daemon = connect(await addMachine());
  await vi.waitFor(() =>
    expect(daemon.latest()?.deletedAgentIds).toContain(agent.id),
  );
  for (const agentId of [agent.id, agent.id, crypto.randomUUID()])
    daemon.send({ event: DaemonEvent.ConfirmAgentDeleted, data: { agentId } });

  await vi.waitFor(async () => {
    await createAgent(machine.runtimeId);
    expect(daemon.latest()?.deletedAgentIds).not.toContain(agent.id);
  });
  // Проект мог лежать в личной папке агента, которого удалят позже.
  expect(daemon.latest()?.projectFolders).toContain('/long/gone');
});

it('tells a machine about every project folder it must not delete', async () => {
  const [machine, other] = [await addMachine(), await addMachine()];
  const deleted = await createAgent(machine.runtimeId);
  await update(deleted, { folders: ['/deleted/project'] });
  const elsewhere = await createAgent(other.runtimeId);
  await update(elsewhere, { folders: ['/other/machine'] });
  const idle = await createAgent(machine.runtimeId);
  await update(idle, { folders: ['/without/runtime'], runtimeId: null });
  await request('DELETE', agentPath(deleted.id));

  const daemon = connect(machine);

  await vi.waitFor(() => {
    expect(daemon.latest()?.deletedAgentIds).toContain(deleted.id);
    expect(daemon.latest()?.projectFolders).toEqual(
      expect.arrayContaining([
        '/deleted/project',
        '/other/machine',
        '/without/runtime',
      ]),
    );
  });
});

it('ignores a confirmation from a machine that has not proved its identity', async () => {
  const socket = new WebSocket(
    `${url.replace('http', 'ws')}${MachinesApi.Connect}`,
  );
  const closed = new Promise((resolve) => socket.once('close', resolve));
  socket.once('message', () =>
    socket.send(
      JSON.stringify({
        event: DaemonEvent.ConfirmAgentDeleted,
        data: { agentId: crypto.randomUUID() },
      }),
    ),
  );

  await closed;
});
