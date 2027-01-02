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

import { AgentFilesRejected } from './application/exceptions/index.js';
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
      new AgentFilesRejected(ChatsErrorCode.MemoryChanged),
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

it('answers the commands of the skills', async () => {
  const client = daemon.openClient();
  const source = {
    owner: 'ann',
    repo: 'kit',
    commit: 'a'.repeat(40),
    path: 'pdf',
  };
  const found = { name: 'pdf', description: 'Reads PDF', source };
  const permissions = { allowedTools: [], hasHooks: false };
  const preview = { ...found, ...permissions, instructions: 'a', files: [] };
  const installedAt = new Date().toISOString();
  const installed = { ...found, ...permissions, installedAt };
  daemon.skills.list.mockResolvedValue([installed]);
  daemon.skills.find.mockResolvedValue([found]);
  daemon.skills.preview.mockResolvedValue(preview);
  daemon.skills.readFile.mockResolvedValue(null);
  daemon.skills.install.mockResolvedValue(installed);

  const link = 'github.com/ann/kit';
  client.send({ command: ChatCommand.ListSkills, data: { agentId } }, id);
  client.send({ command: ChatCommand.FindSkills, data: { link } }, id);
  client.send({ command: ChatCommand.PreviewSkill, data: { source } }, id);
  client.send(
    { command: ChatCommand.LoadSkillFile, data: { source, file: 'a' } },
    id,
  );
  client.send(
    { command: ChatCommand.InstallSkill, data: { agentId, source } },
    id,
  );
  client.send(
    { command: ChatCommand.RemoveSkill, data: { agentId, name: 'pdf' } },
    id,
  );
  await settle();

  const commandId = id;
  const answers = client.events.slice(-6);
  expect(answers).toHaveLength(6);
  expect(answers).toEqual(
    expect.arrayContaining([
      {
        event: ChatEvent.SkillsListed,
        data: { commandId, skills: [installed] },
      },
      { event: ChatEvent.SkillsFound, data: { commandId, skills: [found] } },
      { event: ChatEvent.SkillPreviewed, data: { commandId, skill: preview } },
      { event: ChatEvent.SkillFileLoaded, data: { commandId, text: null } },
      {
        event: ChatEvent.SkillInstalled,
        data: { commandId, skill: installed },
      },
      { event: ChatEvent.SkillRemoved, data: { commandId } },
    ]),
  );
  expect(daemon.skills.remove).toHaveBeenCalledWith({ agentId, name: 'pdf' });
});
