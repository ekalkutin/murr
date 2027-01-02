import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, expect, it } from 'vitest';

import {
  ChatCommand,
  ChatEvent,
  ChatsErrorCode,
} from '@murr/contracts/daemon/chats';

import { MemoryRejected } from './application/exceptions/index.js';
import { settle, TestDaemon } from './testing/chats-harness.js';

const agentId = crypto.randomUUID();
const id = crypto.randomUUID();
const file = 'MEMORY.md';
let directory: string;
let daemon: TestDaemon;

beforeEach(() => {
  Logger.overrideLogger(false);
  directory = mkdtempSync(join(tmpdir(), 'murr-chats-'));
  daemon = new TestDaemon(join(directory, 'chats.db'));
});

afterEach(() => {
  daemon.crash();
  rmSync(directory, { recursive: true });
});

const save = { agentId, file, text: 'Likes lapsang', baseHash: null };

it('answers the commands of the memory', async () => {
  const client = daemon.openClient();
  daemon.memory.list.mockResolvedValue([]);
  daemon.memory.load.mockResolvedValue({ text: 'Tea', hash: 'a' });
  daemon.memory.save.mockResolvedValue({ hash: 'b' });

  client.send({ command: ChatCommand.ListMemory, data: { agentId } }, id);
  client.send({ command: ChatCommand.LoadMemory, data: { agentId, file } }, id);
  client.send({ command: ChatCommand.SaveMemory, data: save }, id);
  await settle();

  expect(client.events.slice(-3)).toEqual([
    { event: ChatEvent.MemoryListed, data: { commandId: id, files: [] } },
    {
      event: ChatEvent.MemoryLoaded,
      data: { commandId: id, text: 'Tea', hash: 'a' },
    },
    { event: ChatEvent.MemorySaved, data: { commandId: id, hash: 'b' } },
  ]);
  expect(daemon.memory.save).toHaveBeenCalledWith(save);
});

it('says why the memory was not saved', async () => {
  const client = daemon.openClient();
  for (const [error, code] of [
    [
      new MemoryRejected(ChatsErrorCode.MemoryChanged),
      ChatsErrorCode.MemoryChanged,
    ],
    [new Error('the disk is full'), ChatsErrorCode.StorageFailed],
  ] as const) {
    daemon.memory.save.mockRejectedValueOnce(error);
    client.send({ command: ChatCommand.SaveMemory, data: save }, id);
    await settle();
    expect(client.events.at(-1)).toEqual({
      event: ChatEvent.CommandRejected,
      data: { commandId: id, code },
    });
  }
});

it('waits for a subscription and keeps the text out of the database', async () => {
  const silent = daemon.openSilentClient();
  const command = { command: ChatCommand.SaveMemory, data: save } as const;
  expect(silent.send(command)).toBe(ChatsErrorCode.NotSubscribed);
  expect(daemon.memory.save).not.toHaveBeenCalled();

  daemon.memory.save.mockResolvedValue({ hash: 'b' });
  daemon.openClient().send(command, id);
  await settle();

  const files = readdirSync(directory).map((name) =>
    readFileSync(join(directory, name), 'latin1'),
  );
  expect(files.join()).not.toMatch(new RegExp(`lapsang|${id}`));
});
