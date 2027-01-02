import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';

import { Logger } from '@nestjs/common';
import { EMPTY, Subject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  ChatCommand,
  ChatEvent,
  CHATS_PROTOCOL_VERSION,
  RunStatus,
  type ChatEventDto,
} from '@murr/contracts/daemon/chats';

import { KnownAgents } from '../../agents/index.js';
import { AgentFoldersImpl } from '../../agents/infrastructure/agent-folders.impl.js';
import { ChatStorageImpl } from '../infrastructure/adapters/chat-storage.impl.js';
import { LocalClients } from '../infrastructure/local-socket/local-clients.js';
import { FakeAgentRuntime } from '../testing/fake-agent-runtime.js';

import { Chats } from './chats.js';
import type {
  AgentFolder,
  AgentMemory,
  AgentSkills,
  MachineMcpServers,
} from './ports/index.js';

const lock = { isAcquired: true };
const machineId = crypto.randomUUID();
const agentId = crypto.randomUUID();
let home: string;
let path: string;
let agentFolder: string;
let runtime: FakeAgentRuntime;
let chats: Chats;

const createChats = () => {
  runtime = new FakeAgentRuntime();
  return new Chats(
    new ChatStorageImpl(path),
    runtime,
    new AgentFoldersImpl(join(home, 'Murr'), new KnownAgents()),
    {} as AgentMemory,
    {} as AgentSkills,
    { changes: EMPTY } as unknown as MachineMcpServers,
  );
};

beforeEach(() => {
  Logger.overrideLogger(false);
  home = mkdtempSync(join(tmpdir(), 'murr-'));
  path = join(home, 'chats.db');
  agentFolder = join(home, 'Murr', agentId);
  chats = createChats();
});

afterEach(async () => {
  await chats.close();
  rmSync(home, { recursive: true, force: true });
});

const openClient = async () => {
  const commands = new Subject<unknown>();
  const events: ChatEventDto[] = [];
  let isClosed = false;
  const connection = await vi.waitFor(() => chats.connect(commands));
  connection.subscribe({
    next: (event) => events.push(event),
    complete: () => (isClosed = true),
  });
  const send = (command: ChatCommand, data: object) =>
    commands.next({ id: crypto.randomUUID(), command, data });
  send(ChatCommand.Subscribe, {
    protocolVersion: CHATS_PROTOCOL_VERSION,
    cursor: null,
  });
  const startChat = async (text: string) => {
    send(ChatCommand.CreateChat, {
      chatId: crypto.randomUUID(),
      agentId,
      message: { id: crypto.randomUUID(), text },
    });
    await vi.waitFor(() => expect(runtime.session.sent).toEqual([text]));
  };
  const snapshot = () =>
    events.find((event) => event.event === ChatEvent.Snapshot)?.data.chats;
  return { startChat, snapshot, isClosed: () => isClosed };
};

const restart = async (id = machineId) => {
  await chats.close();
  chats = createChats();
  chats.open(id, lock);
};

it('keeps chats after a restart and interrupts what was not finished', async () => {
  chats.open(machineId, lock);
  const client = await openClient();
  await client.startChat('Fix the build');
  const { session } = runtime;

  await restart();

  expect(client.isClosed()).toBe(true);
  expect(session.isClosed).toBe(true);
  expect((await openClient()).snapshot()).toMatchObject([
    { title: 'Fix the build', latestRun: { status: RunStatus.Interrupted } },
  ]);
});

it('starts without the chats of another machine and deletes them', async () => {
  chats.open(machineId, lock);
  await (await openClient()).startChat('Secret');
  writeFileSync(`${path}.backup`, 'Secret');

  await restart(crypto.randomUUID());

  expect((await openClient()).snapshot()).toEqual([]);
  expect(existsSync(`${path}.backup`)).toBe(false);
});

it('neither deletes nor replaces chats it cannot read', async () => {
  writeFileSync(path, 'damaged '.repeat(1000));

  chats.open(machineId, lock);

  await expect(chats.deleteAgent(agentId)).resolves.toBe(false);
  expect(() => chats.connect(new Subject())).toThrow(
    'Chats are not available: file is not a database',
  );
  expect(existsSync(path)).toBe(true);
});

it('deletes all chats of an unpaired machine, even those it cannot read', async () => {
  chats.open(machineId, lock);
  const client = await openClient();
  await client.startChat('Secret');
  const { session } = runtime;

  await chats.deleteAll(lock);
  expect(client.isClosed()).toBe(true);
  expect(session.isClosed).toBe(true);
  expect(existsSync(path)).toBe(false);

  writeFileSync(path, 'damaged '.repeat(1000));
  chats.open(machineId, lock);
  await chats.deleteAll(lock);
  expect(existsSync(path)).toBe(false);

  chats.open(crypto.randomUUID(), lock);
  expect((await openClient()).snapshot()).toEqual([]);
});

it('deletes an agent with its chats and folder', async () => {
  chats.open(machineId, lock);
  const client = await openClient();
  await client.startChat('Secret');
  mkdirSync(agentFolder, { recursive: true });
  writeFileSync(join(agentFolder, 'note'), 'mine');

  await expect(chats.deleteAgent(agentId)).resolves.toBe(true);
  expect(existsSync(agentFolder)).toBe(false);
  await expect(chats.deleteAgent(agentId)).resolves.toBe(true);
});

it('works again with a deleted agent the server calls alive', async () => {
  chats.open(machineId, lock);
  const client = await openClient();
  await client.startChat('Before');
  await chats.deleteAgent(agentId);

  await chats.restoreAgents([agentId]);

  await client.startChat('After');
  expect((await openClient()).snapshot()).toHaveLength(1);
});

describe('when the server brings back an agent that is being deleted', () => {
  const deleteFolder = vi.fn<AgentFolder['delete']>();

  beforeEach(() => {
    deleteFolder.mockReset();
    chats = new Chats(
      new ChatStorageImpl(path),
      runtime,
      { delete: deleteFolder },
      {} as AgentMemory,
      {} as AgentSkills,
      { changes: EMPTY } as unknown as MachineMcpServers,
    );
    chats.open(machineId, lock);
  });

  it('stops deleting and works with it again', async () => {
    deleteFolder.mockRejectedValue(new Error('no access'));
    const deletion = chats.deleteAgent(agentId);
    await vi.waitFor(() => expect(deleteFolder).toHaveBeenCalledOnce());

    await chats.restoreAgents([agentId]);

    await expect(deletion).resolves.toBe(false);
    expect(deleteFolder).toHaveBeenCalledOnce();
    await (await openClient()).startChat('After');
  });

  it('tells a deletion that has already reached the folder', async () => {
    deleteFolder.mockImplementation(
      (_, signal) =>
        new Promise((_resolve, reject) =>
          signal.addEventListener('abort', () => reject(signal.reason)),
        ),
    );
    const deletion = chats.deleteAgent(agentId);
    await vi.waitFor(() => expect(deleteFolder).toHaveBeenCalledOnce());

    await chats.restoreAgents([agentId]);

    await expect(deletion).resolves.toBe(false);
  });

  it('deletes it when the user asks again', async () => {
    deleteFolder.mockRejectedValueOnce(new Error('no access'));
    void chats.deleteAgent(agentId);
    await vi.waitFor(() => expect(deleteFolder).toHaveBeenCalledOnce());

    const restoring = chats.restoreAgents([agentId]);
    await vi.waitFor(async () =>
      expect(await chats.deleteAgent(agentId)).toBe(true),
    );
    await restoring;
  });
});

it('opens chats that came from a copy together with another pairing', async () => {
  const restoredId = crypto.randomUUID();
  const copy = join(home, 'copy');
  chats.open(restoredId, lock);
  await (await openClient()).startChat('From the copy');
  await chats.close();
  renameSync(path, copy);
  chats = createChats();
  chats.open(machineId, lock);
  await (await openClient()).startChat('Of another machine');

  renameSync(copy, path);
  await chats.reopen(restoredId, lock);

  expect((await openClient()).snapshot()).toMatchObject([
    { title: 'From the copy' },
  ]);
});

it('keeps the folder of a deleted agent while its processes may write there', async () => {
  chats.open(machineId, lock);
  await (await openClient()).startChat('Start a server');
  mkdirSync(agentFolder, { recursive: true });
  runtime.session.close = () => Promise.reject(new Error('still running'));

  await expect(chats.deleteAgent(agentId)).resolves.toBe(false);
  expect(existsSync(agentFolder)).toBe(true);
});

it('serves clients of this computer through a file, line by line', async () => {
  const socketPath = join(home, 's');
  const clients = new LocalClients(chats);
  await clients.start(socketPath);

  // Чаты ещё не открыты.
  const early = connect(socketPath);
  await new Promise((resolve) => early.once('close', resolve));

  chats.open(machineId, lock);
  await openClient();
  const socket = connect(socketPath);
  const lines = createInterface(socket)[Symbol.asyncIterator]();
  const id = crypto.randomUUID();
  const data = { protocolVersion: CHATS_PROTOCOL_VERSION, cursor: null };
  socket.write(`${JSON.stringify({ id, command: 'subscribe', data })}\n`);
  const event = async () => JSON.parse((await lines.next()).value!);

  expect(await event()).toMatchObject({ event: ChatEvent.Snapshot });
  expect(await event()).toEqual({
    event: ChatEvent.CommandAccepted,
    data: { commandId: id },
  });
  const closed = new Promise((resolve) => socket.once('close', resolve));
  socket.write('not json\n');
  await closed;
  await clients.stop();
  expect(existsSync(socketPath)).toBe(false);
});

it('opens no socket unless asked', async () => {
  const clients = new LocalClients(chats);
  await clients.start(undefined);
  await clients.stop();
});
