import { generateKeyPairSync, sign, type KeyObject } from 'node:crypto';

import { Logger, type INestApplication } from '@nestjs/common';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { WebSocket } from 'ws';
import { z } from 'zod';

import { API_PREFIX } from '@murr/contracts/server/address';
import {
  AgentsApi,
  agentSchema,
  AvatarKind,
  PermissionMode,
  type AgentDto,
  type GeneratedAvatarDto,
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
  type MachineAgentDto,
  type MachineAgentsDto,
} from '@murr/contracts/server/machines';

import { createApp } from '../../../../test/create-app.js';
import { Database } from '../../../shared/database/index.js';
import { UnitOfWork } from '../../../shared/kernel/index.js';

type Owner = Readonly<{ id: string; cookie: string }>;
type TestMachine = Readonly<{
  id: string;
  privateKey: KeyObject;
  runtimeId: string;
}>;

let app: INestApplication;
let url: string;
let owner: Owner;
let stranger: Owner;
const sockets: WebSocket[] = [];

const request = (
  method: string,
  path: string,
  body?: object,
  cookie = owner?.cookie ?? '',
) =>
  fetch(`${url}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', cookie },
    body: body && JSON.stringify(body),
  });

const signUp = async (email: string): Promise<Owner> => {
  const response = await request(
    'POST',
    IdentityApi.SignUp,
    { email, password: 'correct horse' },
    '',
  );
  const cookie = response.headers.getSetCookie()[0]!.split(';')[0]!;
  return { id: accountSchema.parse(await response.json()).id, cookie };
};

const addMachine = (ownerId = owner.id): Promise<TestMachine> =>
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
  const settled: string[] = [];
  const send = (event: DaemonEventDto) => socket.send(JSON.stringify(event));
  socket.on('message', (data) => {
    const event = serverEventSchema.parse(JSON.parse(String(data)));
    if (event.event === ServerEvent.Agents) lists.push(event.data);
    if (event.event === ServerEvent.AgentsSettled)
      settled.push(...event.data.agentIds);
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
  return { socket, send, latest: () => lists.at(-1), lists, settled };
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

/** Агента ещё нет в копии, из которой восстановили базу. */
const lose = ({ id }: AgentDto) =>
  app.get(UnitOfWork).run(async () => {
    await app.get(Database).writer.orm.agents.Agent.where({ id }).deleteAll();
  });

const readAgent = async (id: string, { cookie }: Owner = owner) => {
  const response = await request('GET', AgentsApi.List, undefined, cookie);
  return z
    .array(agentSchema)
    .parse(await response.json())
    .find((agent) => agent.id === id);
};

const toOffered = ({ id, name, description, instructions }: AgentDto) => ({
  id,
  name,
  description,
  instructions,
  permissionMode: PermissionMode.Auto,
  folders: ['/home/ann/murr'],
  runtimeKind: RuntimeKind.Codex,
  avatar: null,
});

const agentPath = (id: string) => AgentsApi.Update.replace(':agentId', id);

const update = ({ id, ...agent }: AgentDto, changes: Partial<UpdateAgentDto>) =>
  request('PUT', agentPath(id), { ...agent, ...changes });

beforeAll(async () => {
  app = await createApp();
  url = `${await app.getUrl()}${API_PREFIX}`;
  owner = await signUp('owner@example.com');
  stranger = await signUp('stranger@example.com');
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
          description: 'Checks pull requests',
          instructions: 'Be brief.',
          permissionMode: PermissionMode.Ask,
          folders: [],
          runtimeKind: RuntimeKind.Codex,
          avatar: agent.avatar,
        },
      ],
      deletedAgentIds: [],
      projectFolders: [],
      accountId: owner.id,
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

it('keeps the deletions of one account from the machines of another', async () => {
  const machine = await addMachine();
  const agent = await createAgent(machine.runtimeId);
  await update(agent, { folders: ['/private/project'] });
  await request('DELETE', agentPath(agent.id));

  const foreign = connect(await addMachine(stranger.id));
  await vi.waitFor(() =>
    expect(foreign.latest()).toEqual({
      agents: [],
      deletedAgentIds: [],
      projectFolders: [],
      accountId: stranger.id,
    }),
  );
  foreign.send({
    event: DaemonEvent.ConfirmAgentDeleted,
    data: { agentId: agent.id },
  });
  // Ответ на следующее сообщение приходит уже после подтверждения.
  foreign.send({
    event: DaemonEvent.OfferAgents,
    data: { accountId: owner.id, agents: [toOffered(agent)] },
  });
  await vi.waitFor(() => expect(foreign.settled).toEqual([agent.id]));

  const daemon = connect(machine);
  await vi.waitFor(() =>
    expect(daemon.latest()?.deletedAgentIds).toContain(agent.id),
  );
});

it('deletes agents while their machines are being unpaired', async () => {
  for (let round = 0; round < 5; round++) {
    const machines = [await addMachine(), await addMachine()];
    const agents = await Promise.all(
      [0, 1, 0].map((index) => createAgent(machines[index]!.runtimeId)),
    );

    const responses = await Promise.all([
      ...agents.map(({ id }) => request('DELETE', agentPath(id))),
      ...machines.map(({ id }) =>
        request('DELETE', MachinesApi.Unpair.replace(':machineId', id)),
      ),
    ]);

    expect(responses.map(({ ok }) => ok)).toEqual(Array(5).fill(true));
  }
});

describe('an agent the server has lost', () => {
  const offer = async (
    machine: TestMachine,
    agents: MachineAgentDto[],
    accountId = owner.id,
  ) => {
    const daemon = connect(machine);
    await vi.waitFor(() => expect(daemon.latest()).toBeDefined());
    daemon.send({
      event: DaemonEvent.OfferAgents,
      data: { accountId, agents },
    });
    return daemon;
  };

  it('comes back from its machine with the same id', async () => {
    const log = vi.spyOn(Logger.prototype, 'log');
    const machine = await addMachine();
    const agent = await createAgent(machine.runtimeId);
    await lose(agent);

    const daemon = await offer(machine, [
      { ...toOffered(agent), avatar: agent.avatar as GeneratedAvatarDto },
    ]);

    await vi.waitFor(() => expect(daemon.settled).toEqual([agent.id]));
    expect(await readAgent(agent.id)).toEqual({
      ...agent,
      permissionMode: PermissionMode.Auto,
      folders: ['/home/ann/murr'],
    });
    expect(daemon.latest()?.agents).toMatchObject([{ id: agent.id }]);
    expect(log).toHaveBeenCalledWith(expect.stringContaining(agent.id));
    log.mockRestore();
  });

  it('never gets more permissions than it had', async () => {
    const machine = await addMachine();
    const [asking, unclear] = [
      await createAgent(machine.runtimeId),
      await createAgent(machine.runtimeId),
    ];
    await lose(asking);
    await lose(unclear);

    const daemon = await offer(machine, [
      { ...toOffered(unclear), permissionMode: 'everything' as PermissionMode },
      { ...toOffered(asking), permissionMode: PermissionMode.Ask },
    ]);

    await vi.waitFor(() => expect(daemon.settled).toEqual([asking.id]));
    expect((await readAgent(asking.id))?.permissionMode).toBe(
      PermissionMode.Ask,
    );
    expect(await readAgent(unclear.id)).toBeUndefined();
  });

  it('gets another name if its own is taken, and a new picture', async () => {
    const machine = await addMachine();
    const agent = await createAgent(machine.runtimeId);
    await lose(agent);
    const other = await createAgent(machine.runtimeId);

    const daemon = await offer(machine, [
      { ...toOffered(agent), name: other.name.toUpperCase() },
    ]);

    await vi.waitFor(() => expect(daemon.settled).toEqual([agent.id]));
    expect(await readAgent(agent.id)).toMatchObject({
      name: `${other.name.toUpperCase()}-2`,
      avatar: { kind: AvatarKind.Generated },
    });
  });

  it('stays deleted if the user has deleted it', async () => {
    const machine = await addMachine();
    const agent = await createAgent(machine.runtimeId);
    await request('DELETE', agentPath(agent.id));

    const daemon = await offer(machine, [toOffered(agent)]);

    await vi.waitFor(() => expect(daemon.settled).toEqual([agent.id]));
    expect(await readAgent(agent.id)).toBeUndefined();
  });

  it('is not changed by a machine while the server has it', async () => {
    const [machine, other] = [await addMachine(), await addMachine()];
    const agent = await createAgent(machine.runtimeId);

    const daemon = await offer(other, [toOffered(agent)]);

    await vi.waitFor(() => expect(daemon.settled).toEqual([agent.id]));
    expect(await readAgent(agent.id)).toEqual(agent);
  });

  it('is not taken from the machine of another account', async () => {
    const agent = await createAgent((await addMachine()).runtimeId);
    const foreign = await addMachine(stranger.id);

    const daemon = await offer(foreign, [toOffered(agent)], stranger.id);
    await vi.waitFor(() => expect(daemon.settled).toEqual([agent.id]));
    await lose(agent);
    daemon.send({
      event: DaemonEvent.OfferAgents,
      data: { accountId: owner.id, agents: [toOffered(agent)] },
    });
    await vi.waitFor(() => expect(daemon.settled).toHaveLength(2));

    expect(await readAgent(agent.id)).toBeUndefined();
    expect(await readAgent(agent.id, stranger)).toBeUndefined();
  });

  it('waits until its runtime is known again', async () => {
    const machine = await addMachine();
    const agent = await createAgent(machine.runtimeId);
    await lose(agent);

    const daemon = await offer(machine, [
      { ...toOffered(agent), runtimeKind: RuntimeKind.ClaudeCode },
      { ...toOffered(agent), id: crypto.randomUUID(), name: 'second' },
    ]);

    await vi.waitFor(() => expect(daemon.settled).toHaveLength(1));
    expect(daemon.settled).not.toContain(agent.id);

    // На каждый список машина отвечает новым предложением.
    const count = daemon.lists.length;
    daemon.send({
      event: DaemonEvent.OfferAgents,
      data: {
        accountId: owner.id,
        agents: [{ ...toOffered(agent), runtimeKind: RuntimeKind.ClaudeCode }],
      },
    });
    daemon.send({
      event: DaemonEvent.OfferAgents,
      data: { accountId: stranger.id, agents: [toOffered(agent)] },
    });
    await vi.waitFor(() => expect(daemon.settled).toHaveLength(2));
    expect(daemon.lists).toHaveLength(count);
    expect(await readAgent(agent.id)).toBeUndefined();
  });

  it('is offered only by a machine that has proved its identity', async () => {
    const agent = await createAgent((await addMachine()).runtimeId);
    await lose(agent);

    const socket = new WebSocket(
      `${url.replace('http', 'ws')}${MachinesApi.Connect}`,
    );
    const closed = new Promise((resolve) => socket.once('close', resolve));
    socket.once('message', () =>
      socket.send(
        JSON.stringify({
          event: DaemonEvent.OfferAgents,
          data: { accountId: owner.id, agents: [toOffered(agent)] },
        }),
      ),
    );

    await closed;
    expect(await readAgent(agent.id)).toBeUndefined();
  });
});
