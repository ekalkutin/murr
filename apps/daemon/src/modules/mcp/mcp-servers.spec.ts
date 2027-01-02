import {
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import {
  ChatsErrorCode,
  mcpServerSchema,
  type NewMcpConnectionDto,
} from '@murr/contracts/daemon/chats';

import { toDto } from './domain/mcp-server.js';
import { connectionTo, MACHINE_ID, openMcp } from './testing/open-mcp.js';

const serverId = crypto.randomUUID();
const url = 'https://shop.example.com/mcp';
let directory: string;
let file: string;

beforeEach(() => {
  Logger.overrideLogger(false);
  directory = mkdtempSync(join(tmpdir(), 'murr-mcp-'));
  file = join(directory, 'mcp.json');
});

afterEach(() => rmSync(directory, { recursive: true }));

const open = () => openMcp(directory).servers;
const save = (
  servers: ReturnType<typeof open>,
  connection: NewMcpConnectionDto,
  changes: object = {},
) =>
  servers.save({
    serverId,
    name: 'shop',
    agentIds: [],
    connection,
    ...changes,
  });
const codeOf = (action: () => unknown) => {
  try {
    action();
    return null;
  } catch (error) {
    return (error as { code: string }).code;
  }
};

it('keeps the servers in a file only the user can read', () => {
  const secret = { name: 'X-Key', value: 'very-secret' };
  save(open(), connectionTo(url, { headers: [secret] }));

  expect(statSync(file).mode & 0o777).toBe(0o600);
  const [server] = open().list();
  expect(server?.connection).toMatchObject({ headers: [secret] });

  const dto = toDto(server!);
  expect(mcpServerSchema.parse(dto)).toEqual(dto);
  expect(JSON.stringify(dto)).not.toContain('very-secret');
});

it('keeps a secret that is not given again, but only for the same address', () => {
  const servers = open();
  const given = { name: 'X-Key', value: 'a' };
  const kept = { name: 'X-Key', value: null };
  save(servers, connectionTo(url, { headers: [given] }));
  save(servers, connectionTo(url, { headers: [kept] }), { name: 'store' });
  expect(servers.find(serverId)).toMatchObject({
    name: 'store',
    connection: { headers: [given] },
  });

  for (const connection of [
    connectionTo('https://evil.example.com/mcp', { headers: [kept] }),
    connectionTo(url, { headers: [{ name: 'X-Other', value: null }] }),
    connectionTo(url, { app: { clientId: 'a', clientSecret: null } }),
  ])
    expect(codeOf(() => save(servers, connection))).toBe(
      ChatsErrorCode.McpSecretNeeded,
    );
});

it('keeps the environment of a program whose arguments have changed', () => {
  const servers = open();
  const program = { type: 'command' as const, command: 'npx', args: ['a'] };
  save(servers, { ...program, env: [{ name: 'KEY', value: 'a' }] });
  save(servers, {
    ...program,
    args: ['b'],
    env: [{ name: 'KEY', value: null }],
  });
  expect(servers.find(serverId)?.connection).toEqual({
    ...program,
    args: ['b'],
    env: [{ name: 'KEY', value: 'a' }],
  });
});

it('takes only one server with a name', () => {
  const servers = open();
  save(servers, connectionTo(url));
  const other = { serverId: crypto.randomUUID() };
  expect(codeOf(() => save(servers, connectionTo(url), other))).toBe(
    ChatsErrorCode.McpNameTaken,
  );
  expect(codeOf(() => save(servers, connectionTo(url)))).toBeNull();
  expect(servers.list()).toHaveLength(1);
});

it('tells about every change', () => {
  const servers = open();
  const onChange = vi.fn();
  servers.changes.subscribe(onChange);
  save(servers, connectionTo(url));
  servers.remove(serverId);
  servers.remove(serverId);
  expect(onChange.mock.calls.map(([list]) => list.length)).toEqual([1, 0]);
});

it('never overwrites a damaged file', () => {
  writeFileSync(file, '{"key": "a');
  const servers = open();
  expect(servers.ofAgent('a')).toEqual([]);
  expect(codeOf(() => servers.list())).toBe(ChatsErrorCode.McpUnreadable);
  expect(codeOf(() => save(servers, connectionTo(url)))).toBe(
    ChatsErrorCode.McpUnreadable,
  );
  expect(readFileSync(file, 'utf8')).toBe('{"key": "a');
});

it('deletes the servers of another machine', () => {
  save(open(), connectionTo(url));
  const servers = open();
  servers.open(crypto.randomUUID());
  expect(servers.list()).toEqual([]);
  servers.open(MACHINE_ID);
  expect(servers.list()).toEqual([]);
});
