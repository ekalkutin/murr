import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, expect, it } from 'vitest';

import {
  ChatCommand,
  ChatEvent,
  ChatsErrorCode,
  McpSignInStatus,
  type McpServerDto,
} from '@murr/contracts/daemon/chats';

import { CommandRejected } from './application/exceptions/index.js';
import { settle, TestDaemon } from './testing/chats-harness.js';

const id = crypto.randomUUID();
const serverId = crypto.randomUUID();
const url = 'https://shop.example.com/mcp';
const server: McpServerDto = {
  id: serverId,
  name: 'shop',
  agentIds: [],
  connection: {
    type: 'url',
    url,
    query: [],
    headers: ['X-Key'],
    app: null,
    signIn: McpSignInStatus.NotNeeded,
  },
};
const save = {
  serverId,
  name: 'shop',
  agentIds: [],
  connection: {
    type: 'url' as const,
    url,
    query: [],
    headers: [{ name: 'X-Key', value: 'very-secret' }],
    app: null,
  },
};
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

it('answers the commands about MCP servers', async () => {
  const client = daemon.openClient();
  const { mcpServers } = daemon;
  const check = { result: 'works' as const, tools: [], details: null };
  mcpServers.list.mockResolvedValue([server]);
  mcpServers.save.mockResolvedValue(server);
  mcpServers.check.mockResolvedValue(check);
  mcpServers.startSignIn.mockResolvedValue(url);
  mcpServers.finishSignIn.mockResolvedValue(server);
  mcpServers.signOut.mockResolvedValue(server);

  const byId = { serverId };
  client.send({ command: ChatCommand.ListMcpServers, data: {} }, id);
  client.send({ command: ChatCommand.SaveMcpServer, data: save }, id);
  client.send({ command: ChatCommand.CheckMcpServer, data: byId }, id);
  client.send(
    {
      command: ChatCommand.StartMcpSignIn,
      data: { serverId, return: { to: 'loopback' } },
    },
    id,
  );
  client.send(
    { command: ChatCommand.FinishMcpSignIn, data: { query: '?code=a' } },
    id,
  );
  client.send({ command: ChatCommand.SignOutMcpServer, data: byId }, id);
  client.send({ command: ChatCommand.RemoveMcpServer, data: byId }, id);
  await settle();

  const updated = {
    event: ChatEvent.McpServerUpdated,
    data: { commandId: id, server },
  };
  expect(client.events.slice(-7)).toEqual([
    {
      event: ChatEvent.McpServersListed,
      data: { commandId: id, servers: [server] },
    },
    updated,
    { event: ChatEvent.McpServerChecked, data: { commandId: id, ...check } },
    { event: ChatEvent.McpSignInStarted, data: { commandId: id, url } },
    updated,
    updated,
    { event: ChatEvent.McpServerRemoved, data: { commandId: id } },
  ]);
  expect(mcpServers.save).toHaveBeenCalledWith(save);
  expect(mcpServers.finishSignIn).toHaveBeenCalledWith('?code=a');
});

it('tells every client about a change and says why a command failed', async () => {
  const clients = [daemon.openClient(), daemon.openClient()];
  daemon.mcpServers.changes.next([server]);
  for (const client of clients)
    expect(client.events.at(-1)).toEqual({
      event: ChatEvent.McpServersChanged,
      data: { servers: [server] },
    });

  daemon.mcpServers.save.mockRejectedValue(
    new CommandRejected(ChatsErrorCode.McpNameTaken),
  );
  clients[0]!.send({ command: ChatCommand.SaveMcpServer, data: save }, id);
  await settle();
  expect(clients[0]!.events.at(-1)).toEqual({
    event: ChatEvent.CommandRejected,
    data: { commandId: id, code: ChatsErrorCode.McpNameTaken },
  });
});

it('keeps no keys in the database of the chats', async () => {
  daemon.mcpServers.save.mockResolvedValue(server);
  daemon
    .openClient()
    .send({ command: ChatCommand.SaveMcpServer, data: save }, id);
  await settle();
  for (const name of readdirSync(directory))
    expect(readFileSync(join(directory, name)).includes('very-secret')).toBe(
      false,
    );
});
