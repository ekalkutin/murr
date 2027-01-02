import {
  createPublicKey,
  generateKeyPairSync,
  sign,
  type KeyObject,
} from 'node:crypto';
import { on, once } from 'node:events';

import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { WebSocket } from 'ws';
import { z } from 'zod';

import { API_PREFIX } from '@murr/contracts/server/address';
import { CommonErrorCode } from '@murr/contracts/server/errors';
import { accountSchema, IdentityApi } from '@murr/contracts/server/identity';
import {
  createdPairingCodeSchema,
  DaemonEvent,
  MACHINE_PROTOCOL_VERSION,
  MACHINE_UNPAIRED_REASON,
  machineAuthenticationText,
  MachineCloseCode,
  machineRestorationText,
  MachinesApi,
  machineSchema,
  MachinesErrorCode,
  MachineStatus,
  MachineUpdateStatus,
  pairedMachineSchema,
  RuntimeKind,
  RuntimeStatus,
  RuntimeUpdateStatus,
  ServerEvent,
  serverEventSchema,
  type AuthenticateMachineDto,
  type DaemonEventDto,
  type MachineDto,
  type ReportedRuntimeDto,
  type ServerEventDto,
} from '@murr/contracts/server/machines';

import { createApp } from '../../../../test/create-app.js';
import { Database } from '../../../shared/database/index.js';
import { UnitOfWork } from '../../../shared/kernel/index.js';
import {
  MachineRepository,
  PairingCodeRepository,
  RuntimeRepository,
} from '../application/ports/index.js';
import { PairingCode } from '../domain/entities/index.js';

type Owner = Readonly<{ cookie: string; id: string }>;

let app: INestApplication;
let url: string;
let owner: Owner;
let stranger: Owner;

const request = (
  method: string,
  path: string,
  { cookie = '', body }: { cookie?: string; body?: object } = {},
): Promise<Response> =>
  fetch(`${url}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', cookie },
    body: body && JSON.stringify(body),
  });

const signUp = async (email: string): Promise<Owner> => {
  const response = await request('POST', IdentityApi.SignUp, {
    body: { email, password: 'correct horse' },
  });
  const cookie = response.headers.getSetCookie()[0]!.split(';')[0]!;
  const { id } = accountSchema.parse(await response.json());

  return { cookie, id };
};

const createCode = async ({ cookie }: Owner): Promise<string> => {
  const response = await request('POST', MachinesApi.CreatePairingCode, {
    cookie,
  });

  return createdPairingCodeSchema.parse(await response.json()).code;
};

const pair = (
  code: string,
  publicKey: KeyObject = generateKeyPairSync('ed25519').publicKey,
): Promise<Response> =>
  request('POST', MachinesApi.Pair, {
    body: {
      code,
      name: 'home-pc',
      publicKey: publicKey
        .export({ type: 'spki', format: 'der' })
        .toString('base64'),
    },
  });

const pairMachine = async () => {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const response = await pair(await createCode(owner), publicKey);
  const { machineId } = pairedMachineSchema.parse(await response.json());

  return { id: machineId, privateKey };
};

const requestMachines = ({ cookie }: Owner): Promise<Response> =>
  request('GET', MachinesApi.List, { cookie });

const listMachines = async (account: Owner): Promise<MachineDto[]> =>
  z.array(machineSchema).parse(await (await requestMachines(account)).json());

const findMachine = async (id: string) =>
  (await listMachines(owner)).find((machine) => machine.id === id);

const statusOf = async (id: string) => (await findMachine(id))?.status;

const unpair = (id: string, { cookie }: Owner): Promise<Response> =>
  request('DELETE', MachinesApi.Unpair.replace(':machineId', id), { cookie });

/** Сообщения ждут здесь: пришедшие подряд `once()` потерял бы. */
const inboxes = new WeakMap<WebSocket, AsyncIterator<unknown[]>>();

/** Список агентов приходит сам, здесь он не нужен. */
const receive = async (socket: WebSocket): Promise<ServerEventDto> => {
  const inbox = inboxes.get(socket) ?? on(socket, 'message');
  inboxes.set(socket, inbox);
  for (;;) {
    const { value } = await inbox.next();
    const event = serverEventSchema.parse(JSON.parse(String(value[0])));
    // Эти списки приходят при каждом подключении, их проверяют отдельно.
    const isList =
      event.event === ServerEvent.Agents || event.event === ServerEvent.Devices;
    if (!isList) return event;
  }
};

const send = (socket: WebSocket, event: DaemonEventDto) =>
  socket.send(JSON.stringify(event));

/** Отвечает на вызов сервера ключом `privateKey`. */
const connect = async (
  machineId: string,
  privateKey: KeyObject,
  report: Partial<AuthenticateMachineDto> = {},
): Promise<WebSocket> => {
  const socket = new WebSocket(
    `${url.replace('http', 'ws')}${MachinesApi.Connect}`,
  );
  const challenge = await receive(socket);
  if (challenge.event !== ServerEvent.Challenge)
    throw new Error(`Unexpected ${challenge.event}`);

  const text = machineAuthenticationText(machineId, challenge.data.nonce);
  const signature = sign(null, Buffer.from(text), privateKey);
  send(socket, {
    event: DaemonEvent.Authenticate,
    data: {
      protocolVersion: MACHINE_PROTOCOL_VERSION,
      machineId,
      signature: signature.toString('base64'),
      version: '1.0.0',
      updateStatus: null,
      ...report,
    },
  });

  return socket;
};

const closing = async (
  socket: WebSocket,
): Promise<{ code: number; reason: string }> => {
  const [code, reason] = await once(socket, 'close');
  return { code, reason: String(reason) };
};

const closeCode = async (socket: WebSocket): Promise<number> =>
  (await closing(socket)).code;

/** Как после отката сервера к копии, в которой этой машины ещё нет. */
const forget = (id: string) =>
  app.get(UnitOfWork).run(async () => {
    await app
      .get(Database)
      .writer.orm.machines.Machine.where({ id })
      .deleteFirst();
  });

beforeAll(async () => {
  app = await createApp();
  url = `${await app.getUrl()}${API_PREFIX}`;
  owner = await signUp('owner@example.com');
  stranger = await signUp('stranger@example.com');
});

afterAll(() => app?.close());

it('pairs a machine with the account that created the code', async () => {
  const { id, privateKey } = await pairMachine();

  expect(await listMachines(owner)).toContainEqual({
    id,
    name: 'home-pc',
    publicKey: createPublicKey(privateKey)
      .export({ format: 'der', type: 'spki' })
      .toString('base64'),
    status: MachineStatus.Offline,
    lastSeenAt: null,
    version: null,
    updateStatus: null,
    runtimes: [],
  });
  expect(await listMachines(stranger)).toEqual([]);
});

describe('a machine the server has forgotten', () => {
  const restore = async (
    { id, privateKey }: { id: string; privateKey: KeyObject },
    {
      account = owner,
      accountId = owner.id,
      signedAccountId = accountId,
      signer = privateKey,
      key = privateKey,
      name = 'home-pc',
      code: givenCode,
    }: {
      name?: string;
      code?: string;
      account?: Owner;
      accountId?: string | null;
      signedAccountId?: string | null;
      signer?: KeyObject;
      key?: KeyObject;
    } = {},
  ) => {
    const code = givenCode ?? (await createCode(account));
    const text = machineRestorationText(id, code, signedAccountId);
    const send = () =>
      request('POST', MachinesApi.Restore, {
        body: {
          code,
          name,
          publicKey: createPublicKey(key)
            .export({ type: 'spki', format: 'der' })
            .toString('base64'),
          machineId: id,
          accountId,
          signature: sign(null, Buffer.from(text), signer).toString('base64'),
        },
      });
    return { response: await send(), send, code };
  };
  const newKey = () => generateKeyPairSync('ed25519').privateKey;
  const codeOf = async (response: Response) =>
    ((await response.json()) as { code: string }).code;

  it('comes back with the same id', async () => {
    const machine = await pairMachine();
    await forget(machine.id);

    const { response } = await restore(machine);

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({
      machineId: machine.id,
      accountId: owner.id,
      name: 'home-pc',
      isCodeAccepted: true,
    });
    const socket = await connect(machine.id, machine.privateKey);
    expect(await receive(socket)).toEqual({ event: ServerEvent.Authenticated });
    socket.close();
  });

  it('gets the same answer again when the first one is lost', async () => {
    const machine = await pairMachine();
    await forget(machine.id);

    const { response, send } = await restore(machine);
    const again = await send();

    expect(again.status).toBe(201);
    expect(await again.json()).toEqual({
      ...((await response.json()) as object),
      isCodeAccepted: false,
    });
  });

  it('hears that its code is wrong and keeps its name', async () => {
    const machine = await pairMachine();

    const { response } = await restore(machine, {
      code: 'WRNG-2222',
      name: 'laptop',
    });

    expect(await response.json()).toEqual({
      machineId: machine.id,
      accountId: owner.id,
      name: 'home-pc',
      isCodeAccepted: false,
    });
    expect(await findMachine(machine.id)).toMatchObject({ name: 'home-pc' });
  });

  it('is not shown to anyone without its key and a code', async () => {
    const machine = await pairMachine();
    const key = newKey();

    const answers = [
      await restore(machine, { code: 'WRNG-2222', signer: key }),
      await restore(machine, { code: 'WRNG-2222', signer: key, key }),
    ];

    for (const { response } of answers) {
      const body = await response.text();
      expect(JSON.parse(body)).toMatchObject({
        code: MachinesErrorCode.PairingCodeInvalid,
      });
      expect(body).not.toContain(machine.id);
      expect(body).not.toContain(owner.id);
    }
  });

  it('is found by a server that remembers it at a new address', async () => {
    const machine = await pairMachine();

    for (const accountId of [owner.id, null]) {
      const { response } = await restore(machine, { accountId });
      expect(await response.json()).toEqual({
        machineId: machine.id,
        accountId: owner.id,
        name: 'home-pc',
        isCodeAccepted: true,
      });
    }
  });

  it('cannot be passed on to another account', async () => {
    const machine = await pairMachine();
    await forget(machine.id);

    const { response } = await restore(machine, {
      account: stranger,
      accountId: stranger.id,
      signedAccountId: owner.id,
    });

    expect(await codeOf(response)).toBe(MachinesErrorCode.MachineNotRestorable);
    expect(await listMachines(stranger)).toEqual([]);
  });

  it('has to prove its key', async () => {
    const machine = await pairMachine();
    await forget(machine.id);

    const { response } = await restore(machine, { signer: newKey() });

    expect(response.status).toBe(409);
    expect(await findMachine(machine.id)).toBeUndefined();
  });

  it('does not take an id or a key that is in use', async () => {
    const machine = await pairMachine();
    const key = newKey();

    const taken = [
      await restore(machine, { key, signer: key }),
      await restore({ ...machine, id: crypto.randomUUID() }),
    ];
    for (const { response } of taken)
      expect(await codeOf(response)).toBe(
        MachinesErrorCode.MachineNotRestorable,
      );

    const foreign = await restore(machine, { account: stranger });
    expect(await codeOf(foreign.response)).toBe(
      MachinesErrorCode.MachineOfAnotherAccount,
    );
    expect(await statusOf(machine.id)).toBe(MachineStatus.Offline);
    expect(await listMachines(stranger)).toEqual([]);
  });

  it('does not come back after the user has unpaired it', async () => {
    const machine = await pairMachine();
    await unpair(machine.id, owner);

    expect(await codeOf((await restore(machine)).response)).toBe(
      MachinesErrorCode.MachineNotRestorable,
    );
  });

  it('does not bring the chats of one account to another', async () => {
    const machine = await pairMachine();
    await forget(machine.id);

    const { response, code } = await restore(machine, { account: stranger });
    expect(await codeOf(response)).toBe(
      MachinesErrorCode.MachineOfAnotherAccount,
    );
    const unsure = await restore(machine, { accountId: null });
    expect(await codeOf(unsure.response)).toBe(
      MachinesErrorCode.MachineOfAnotherAccount,
    );

    // Код не потрачен: им машину можно привязать заново.
    const paired = await (await pair(code)).json();
    expect(paired).toMatchObject({ accountId: stranger.id });
    await unpair(pairedMachineSchema.parse(paired).machineId, stranger);
  });

  it('is restored once when asked twice at the same time', async () => {
    const machine = await pairMachine();
    await forget(machine.id);

    const answers = await Promise.all([restore(machine), restore(machine)]);

    expect(answers.map(({ response }) => response.status)).toEqual([201, 201]);
    const machines = await listMachines(owner);
    expect(machines.filter(({ id }) => id === machine.id)).toHaveLength(1);
  });
});

it('pairs only one machine with a code', async () => {
  const code = await createCode(owner);

  const responses = await Promise.all([pair(code), pair(code), pair(code)]);

  expect(responses.map(({ status }) => status).toSorted()).toEqual([
    201, 404, 404,
  ]);
});

it('pairs a machine once when its daemon repeats the request', async () => {
  const code = await createCode(owner);
  const { publicKey } = generateKeyPairSync('ed25519');

  const responses = await Promise.all([
    pair(code, publicKey),
    pair(code, publicKey),
    pair(code, publicKey),
  ]);
  const machines = await Promise.all(
    responses.map(async (response) =>
      pairedMachineSchema.parse(await response.json()),
    ),
  );

  expect(new Set(machines.map(({ machineId }) => machineId)).size).toBe(1);
});

it('rejects unknown and expired codes the same way', async () => {
  const expired = PairingCode.reconstitute({
    value: 'EXPR-2222',
    ownerId: owner.id,
    expiresAt: new Date(Date.now() - 1),
  });
  await app
    .get(UnitOfWork)
    .run(() => app.get(PairingCodeRepository).save(expired));

  for (const code of [expired.value, 'NNNN-2222']) {
    const response = await pair(code);

    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({
      code: MachinesErrorCode.PairingCodeInvalid,
    });
  }
});

it('accepts only Ed25519 keys and does not waste the code', async () => {
  const code = await createCode(owner);
  const { publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });

  const response = await pair(code, publicKey);

  expect(response.status).toBe(422);
  expect(await response.json()).toMatchObject({
    code: MachinesErrorCode.MachineKeyInvalid,
  });
  expect((await pair(code)).status).toBe(201);
});

it('reports a corrupted stored key as a server fault', async () => {
  const victim = await signUp('corrupted@example.com');
  await app.get(UnitOfWork).run(async () => {
    await app.get(Database).writer.orm.machines.Machine.create({
      ownerId: victim.id,
      name: 'Corrupted',
      publicKey: 'not a key',
    });
  });

  const response = await requestMachines(victim);

  expect(response.status).toBe(500);
  expect(await response.json()).toMatchObject({
    code: 'INTERNAL_SERVER_ERROR',
  });
});

it('requires a session from people', async () => {
  const anonymous = { ...owner, cookie: '' };

  expect((await unpair(crypto.randomUUID(), anonymous)).status).toBe(401);
  expect((await requestMachines(anonymous)).status).toBe(401);
});

it('shows a machine online while its daemon is connected', async () => {
  const { id, privateKey } = await pairMachine();
  const socket = await connect(id, privateKey);
  expect(await receive(socket)).toEqual({ event: ServerEvent.Authenticated });
  expect(await statusOf(id)).toBe(MachineStatus.Online);

  const pong = receive(socket);
  send(socket, { event: DaemonEvent.Ping });
  expect(await pong).toEqual({ event: ServerEvent.Pong });

  socket.close();
  await vi.waitFor(async () =>
    expect(await listMachines(owner)).toContainEqual({
      id,
      name: 'home-pc',
      publicKey: expect.any(String),
      status: MachineStatus.Offline,
      lastSeenAt: expect.any(String),
      version: '1.0.0',
      updateStatus: null,
      runtimes: [],
    }),
  );
});

it('does not let in a machine with a wrong key', async () => {
  const { id } = await pairMachine();
  const { privateKey } = generateKeyPairSync('ed25519');

  const socket = await connect(id, privateKey);

  expect(await closeCode(socket)).toBe(MachineCloseCode.Unknown);
  expect(await statusOf(id)).toBe(MachineStatus.Offline);
});

it('disconnects an unpaired machine and does not let it back', async () => {
  const { id, privateKey } = await pairMachine();
  const socket = await connect(id, privateKey);
  await receive(socket);

  expect((await unpair(id, stranger)).status).toBe(404);
  expect(await statusOf(id)).toBe(MachineStatus.Online);

  const unpaired = {
    code: MachineCloseCode.Unpaired,
    reason: MACHINE_UNPAIRED_REASON,
  };
  const closed = closing(socket);
  expect((await unpair(id, owner)).status).toBe(204);

  expect(await closed).toEqual(unpaired);
  expect(await statusOf(id)).toBeUndefined();
  expect(await closing(await connect(id, privateKey))).toEqual(unpaired);
});

it('does not call a machine unpaired when it has never heard of it', async () => {
  const { id, privateKey } = await pairMachine();
  await forget(id);
  expect(await closeCode(await connect(id, privateKey))).toBe(
    MachineCloseCode.Unknown,
  );

  const unpaired = await pairMachine();
  await unpair(unpaired.id, owner);
  const stolen = generateKeyPairSync('ed25519').privateKey;
  expect(await closeCode(await connect(unpaired.id, stolen))).toBe(
    MachineCloseCode.Unknown,
  );
});

it('lets a machine unpair itself', async () => {
  const { id, privateKey } = await pairMachine();
  const socket = await connect(id, privateKey);
  await receive(socket);

  send(socket, { event: DaemonEvent.Unpair });

  expect(await closeCode(socket)).toBe(MachineCloseCode.Unpaired);
  expect(await statusOf(id)).toBeUndefined();
});

it('does not unpair a machine that has not proved its identity', async () => {
  const { id } = await pairMachine();
  const socket = new WebSocket(
    `${url.replace('http', 'ws')}${MachinesApi.Connect}`,
  );
  await receive(socket);

  send(socket, { event: DaemonEvent.Unpair });

  expect(await closeCode(socket)).not.toBe(MachineCloseCode.Unpaired);
  expect(await statusOf(id)).toBe(MachineStatus.Offline);
});

it('does not tell a machine it is unpaired when the check itself fails', async () => {
  const { id, privateKey } = await pairMachine();
  vi.spyOn(app.get(MachineRepository), 'findById').mockRejectedValueOnce(
    new Error('database is down'),
  );

  const socket = await connect(id, privateKey);

  expect(await closeCode(socket)).not.toBe(MachineCloseCode.Unpaired);
});

it('does not keep a machine unpaired while it was connecting', async () => {
  const { id, privateKey } = await pairMachine();
  const machines = app.get(MachineRepository);
  const findById = machines.findById.bind(machines);
  vi.spyOn(machines, 'findById').mockImplementationOnce(async (machineId) => {
    const machine = await findById(machineId);
    expect((await unpair(id, owner)).status).toBe(204);
    return machine;
  });

  const socket = await connect(id, privateKey);

  expect(await closeCode(socket)).toBe(MachineCloseCode.Unpaired);
});

it('disconnects a machine that disappeared without being unpaired', async () => {
  const { id, privateKey } = await pairMachine();
  const socket = await connect(id, privateKey);
  await receive(socket);
  await forget(id);

  send(socket, { event: DaemonEvent.Ping });

  expect(await closeCode(socket)).toBe(MachineCloseCode.Unknown);
});

it('tells a machine that its key is used by another connection', async () => {
  const { id, privateKey } = await pairMachine();
  const first = await connect(id, privateKey);
  await receive(first);
  const closed = closeCode(first);

  const second = await connect(id, privateKey);
  await receive(second);

  expect(await closed).toBe(MachineCloseCode.ConnectedElsewhere);
  expect(await statusOf(id)).toBe(MachineStatus.Online);
  second.close();
});

it('tells a daemon that it speaks another protocol version', async () => {
  const { id } = await pairMachine();
  const socket = new WebSocket(
    `${url.replace('http', 'ws')}${MachinesApi.Connect}`,
  );
  await receive(socket);

  socket.send(
    JSON.stringify({
      event: DaemonEvent.Authenticate,
      data: { protocolVersion: 0, machineId: id, signature: '' },
    }),
  );

  expect(await closeCode(socket)).toBe(MachineCloseCode.UnsupportedProtocol);
});

it('shows that a machine with another protocol version is updating', async () => {
  const { id, privateKey } = await pairMachine();

  const socket = await connect(id, privateKey, {
    protocolVersion: MACHINE_PROTOCOL_VERSION - 1,
    version: '0.9.0',
    updateStatus: MachineUpdateStatus.Updating,
  });

  expect(await closeCode(socket)).toBe(MachineCloseCode.UnsupportedProtocol);
  expect(await findMachine(id)).toMatchObject({
    status: MachineStatus.Offline,
    lastSeenAt: null,
    version: '0.9.0',
    updateStatus: MachineUpdateStatus.Updating,
  });
});

it('does not trust a report signed with a wrong key', async () => {
  const { id } = await pairMachine();
  const { privateKey } = generateKeyPairSync('ed25519');

  const socket = await connect(id, privateKey, { protocolVersion: 0 });

  expect(await closeCode(socket)).toBe(MachineCloseCode.Unknown);
  expect(await findMachine(id)).toMatchObject({ version: null });
});

it('follows the update of a connected machine', async () => {
  const { id, privateKey } = await pairMachine();
  const socket = await connect(id, privateKey);
  await receive(socket);

  send(socket, {
    event: DaemonEvent.ReportUpdate,
    data: { status: MachineUpdateStatus.Failed },
  });

  await vi.waitFor(async () =>
    expect(await findMachine(id)).toMatchObject({
      status: MachineStatus.Online,
      version: '1.0.0',
      updateStatus: MachineUpdateStatus.Failed,
    }),
  );
  socket.close();
});

it('keeps the id of a runtime when its status changes', async () => {
  const { id, privateKey } = await pairMachine();
  const socket = await connect(id, privateKey);
  await receive(socket);
  const report = async (codex: ReportedRuntimeDto) => {
    send(socket, {
      event: DaemonEvent.ReportRuntimes,
      data: { runtimes: [codex] },
    });
    return vi.waitFor(async () => {
      const runtimes = (await findMachine(id))?.runtimes;
      expect(runtimes).toEqual([{ ...codex, id: expect.any(String) }]);
      return runtimes?.[0]?.id;
    });
  };
  const kind = RuntimeKind.Codex;

  const missing = await report({
    kind,
    status: RuntimeStatus.NotInstalled,
    version: null,
    availableVersion: null,
    updateStatus: null,
  });
  const ready = await report({
    kind,
    status: RuntimeStatus.Ready,
    version: '0.180.0',
    availableVersion: '0.181.0',
    updateStatus: null,
  });

  expect(ready).toBe(missing);
  socket.close();
});

it('asks the machine to update a runtime and follows the progress', async () => {
  const { id, privateKey } = await pairMachine();
  const socket = await connect(id, privateKey);
  await receive(socket);
  const codex: ReportedRuntimeDto = {
    kind: RuntimeKind.Codex,
    status: RuntimeStatus.Outdated,
    version: '0.99.0',
    availableVersion: '0.180.0',
    updateStatus: null,
  };
  const report = (runtime: ReportedRuntimeDto) =>
    send(socket, {
      event: DaemonEvent.ReportRuntimes,
      data: { runtimes: [runtime] },
    });
  const findCodex = async () => (await findMachine(id))?.runtimes[0];
  report(codex);
  const runtimeId = await vi.waitFor(async () => {
    const runtime = await findCodex();
    expect(runtime).toMatchObject(codex);
    return runtime!.id;
  });
  const update = ({ cookie }: Owner) =>
    request(
      'POST',
      MachinesApi.UpdateRuntime.replace(':runtimeId', runtimeId),
      { cookie },
    );

  expect((await update(stranger)).status).toBe(404);
  expect(await findCodex()).toMatchObject(codex);

  const command = receive(socket);
  expect((await update(owner)).status).toBe(202);
  expect(await command).toEqual({
    event: ServerEvent.UpdateRuntime,
    data: { kind: RuntimeKind.Codex },
  });
  expect(await findCodex()).toMatchObject({
    updateStatus: RuntimeUpdateStatus.Updating,
  });

  const { Waiting, Updating, Failed } = RuntimeUpdateStatus;
  report({ ...codex, updateStatus: Waiting });
  await vi.waitFor(async () =>
    expect(await findCodex()).toMatchObject({ updateStatus: Waiting }),
  );
  const repeated = receive(socket);
  expect((await update(owner)).status).toBe(202);
  expect((await repeated).event).toBe(ServerEvent.UpdateRuntime);
  expect(await findCodex()).toMatchObject({ updateStatus: Waiting });

  const cancel = ({ cookie }: Owner) =>
    request(
      'DELETE',
      MachinesApi.CancelRuntimeUpdate.replace(':runtimeId', runtimeId),
      { cookie },
    );
  expect((await cancel(stranger)).status).toBe(404);
  const cancellation = receive(socket);
  expect((await cancel(owner)).status).toBe(202);
  expect(await cancellation).toEqual({
    event: ServerEvent.CancelRuntimeUpdate,
    data: { kind: RuntimeKind.Codex },
  });
  expect(await findCodex()).toMatchObject({ updateStatus: null });

  report({ ...codex, updateStatus: Updating });
  await vi.waitFor(async () =>
    expect(await findCodex()).toMatchObject({ updateStatus: Updating }),
  );
  expect((await cancel(owner)).status).toBe(202);
  expect(await findCodex()).toMatchObject({ updateStatus: Updating });

  report({ ...codex, updateStatus: Failed });
  await vi.waitFor(async () =>
    expect(await findCodex()).toMatchObject({ updateStatus: Failed }),
  );

  socket.close();
  await vi.waitFor(async () =>
    expect(await statusOf(id)).toBe(MachineStatus.Offline),
  );
  const refusal = await update(owner);
  expect(refusal.status).toBe(409);
  expect(await refusal.json()).toMatchObject({
    code: MachinesErrorCode.MachineOffline,
  });
});

it('keeps the last of two reports that come back to back', async () => {
  const { id, privateKey } = await pairMachine();
  const socket = await connect(id, privateKey);
  await receive(socket);
  const report = (version: string, updateStatus: RuntimeUpdateStatus | null) =>
    send(socket, {
      event: DaemonEvent.ReportRuntimes,
      data: {
        runtimes: [
          {
            kind: RuntimeKind.Codex,
            status: RuntimeStatus.Ready,
            version,
            availableVersion: null,
            updateStatus,
          },
        ],
      },
    });
  const saveRuntime = vi.spyOn(app.get(RuntimeRepository), 'save');

  // Порядок записи зависит от базы, поэтому одной пары мало.
  const rounds = 30;
  for (let round = 1; round <= rounds; round += 1) {
    const version = `1.0.${round}`;
    report(version, RuntimeUpdateStatus.Updating);
    report(version, null);
    await vi.waitFor(() =>
      expect(saveRuntime).toHaveBeenCalledTimes(round * 2),
    );
    await Promise.all(saveRuntime.mock.results.map(({ value }) => value));
    await vi.waitFor(async () =>
      expect((await findMachine(id))?.runtimes[0]?.version).toBe(version),
    );
    await new Promise((resolve) => {
      setTimeout(resolve, 20);
    });

    expect((await findMachine(id))?.runtimes[0]).toMatchObject({
      version,
      updateStatus: null,
    });
  }

  saveRuntime.mockRestore();
  socket.close();
});

it('ignores a late report of a connection that was replaced', async () => {
  const { id, privateKey } = await pairMachine();
  const report = (
    socket: WebSocket,
    updateStatus: RuntimeUpdateStatus | null,
  ) =>
    send(socket, {
      event: DaemonEvent.ReportRuntimes,
      data: {
        runtimes: [
          {
            kind: RuntimeKind.Codex,
            status: RuntimeStatus.Ready,
            version: '1.0.0',
            availableVersion: null,
            updateStatus,
          },
        ],
      },
    });
  const runtimes = app.get(RuntimeRepository);
  const { lockByMachine } = runtimes;
  const firstWrite = Promise.withResolvers<void>();
  const lock = vi
    .spyOn(runtimes, 'lockByMachine')
    .mockImplementationOnce(async (machineId) => {
      await lockByMachine.call(runtimes, machineId);
      await firstWrite.promise;
    });

  const old = await connect(id, privateKey);
  await receive(old);
  report(old, null);
  await vi.waitFor(() => expect(lock).toHaveBeenCalledOnce());
  report(old, RuntimeUpdateStatus.Updating);

  const current = await connect(id, privateKey);
  await receive(current);
  report(current, null);
  await vi.waitFor(() => expect(lock).toHaveBeenCalledTimes(2));
  firstWrite.resolve();
  await vi.waitFor(() => expect(lock).toHaveBeenCalledTimes(3));
  await new Promise((resolve) => {
    setTimeout(resolve, 200);
  });

  expect((await findMachine(id))?.runtimes[0]?.updateStatus).toBeNull();
  lock.mockRestore();
  current.close();
});

it('does not accept runtimes from a machine that has not proved its identity', async () => {
  const socket = new WebSocket(
    `${url.replace('http', 'ws')}${MachinesApi.Connect}`,
  );
  await receive(socket);

  const closed = closeCode(socket);
  send(socket, { event: DaemonEvent.ReportRuntimes, data: { runtimes: [] } });

  await closed;
});

it('rejects a malformed machine id', async () => {
  const response = await unpair('nope', owner);

  expect(response.status).toBe(400);
  expect(await response.json()).toMatchObject({
    code: CommonErrorCode.ValidationFailed,
  });
});
