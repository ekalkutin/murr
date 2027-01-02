import { mkdtempSync, rmSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  Client,
  StreamableHTTPClientTransport,
} from '@modelcontextprotocol/client';
import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { FakeMcpServer } from './testing/fake-mcp-server.js';
import { connectionTo, openMcp, WEB } from './testing/open-mcp.js';

const serverId = crypto.randomUUID();
const agentId = crypto.randomUUID();
const key = { name: 'X-Key', value: 'very-secret' };
let directory: string;
let service: FakeMcpServer;
let mcp: ReturnType<typeof openMcp>;
const clients: Client[] = [];

beforeEach(() => {
  Logger.overrideLogger(false);
  directory = mkdtempSync(join(tmpdir(), 'murr-mcp-'));
  mcp = openMcp(directory);
});

afterEach(async () => {
  await Promise.all(clients.splice(0).map((client) => client.close()));
  await mcp.proxy.close();
  service?.stop();
  rmSync(directory, { recursive: true });
});

const add = async (
  access: ConstructorParameters<typeof FakeMcpServer>[0],
  changes: Parameters<typeof connectionTo>[1] = {},
) => {
  service = await new FakeMcpServer(access).start();
  save([agentId], changes);
};
const save = (
  agentIds: string[],
  changes: Parameters<typeof connectionTo>[1] = {},
) =>
  mcp.signIns.save({
    serverId,
    name: 'shop',
    agentIds,
    connection: connectionTo(service.url, changes),
  });
const signIn = async () => {
  const url = await mcp.signIns.start({ serverId, return: WEB });
  await mcp.signIns.finish(service.allow(url).search);
};
const current = () => mcp.servers.findUrl(serverId)?.connection.signIn;

/** Открывает сессию агента и подключается к серверу, как это делает CLI. */
const connect = async () => {
  const connection = await mcp.agents.open(agentId);
  const [server] = connection.servers;
  if (server?.type !== 'http') throw new Error('no server');
  const { url } = server;
  const headers = Object.fromEntries(
    server.headers.map(({ name, value }) => [name, value]),
  );
  const client = new Client({ name: 'agent', version: '1' });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(url), {
      requestInit: { headers },
    }),
  );
  clients.push(client);
  const call = async (name = 'secret_word') => {
    const { content, isError } = await client.callTool({ name, arguments: {} });
    const [first] = content as { text: string }[];
    return { text: first?.text, isError: !!isError };
  };
  return { connection, url, headers, call };
};
const worked = { text: 'pineapple', isError: false };
const failed = (text: string) => ({
  text: expect.stringContaining(text),
  isError: true,
});

it('gives the key to the server and not to the agent', async () => {
  await add(
    { key: key.value },
    { headers: [key], query: [{ name: 'token', value: 'a b' }] },
  );
  const { connection, call } = await connect();
  expect(await call()).toEqual(worked);
  expect(service.requests.at(-1)).toMatchObject({
    url: '/mcp?token=a+b',
    headers: { 'x-key': key.value },
  });
  expect(service.requests.at(-1)?.headers.authorization).toBeUndefined();
  expect(connection.servers[0]?.name).toBe('murr-shop');
  expect(JSON.stringify(connection)).not.toContain(key.value);

  save([agentId], { headers: [{ ...key, value: 'wrong' }] });
  expect(await call()).toEqual(failed('does not accept the key'));
});

it('renews the sign-in once for all chats', async () => {
  await add('sign-in');
  service.settings.lifetimeSeconds = 1;
  await signIn();
  const chats = await Promise.all([connect(), connect(), connect()]);
  for (let round = 1; round <= 2; round++) {
    await new Promise((resolve) => setTimeout(resolve, 1_050));
    const answers = await Promise.all(chats.map(({ call }) => call()));
    expect(answers).toEqual([worked, worked, worked]);
    expect(service).toMatchObject({ renewals: round, reuses: 0 });
  }
  expect(openMcp(directory).servers.find(serverId)).toEqual(
    mcp.servers.find(serverId),
  );
});

it('keeps the sign-in while the service is down', async () => {
  await add('sign-in');
  service.settings.lifetimeSeconds = 1;
  await signIn();
  const { call } = await connect();
  service.settings.isServiceDown = true;
  await new Promise((resolve) => setTimeout(resolve, 1_050));
  expect(await call()).toEqual(failed('could not renew'));
  service.settings.isServiceDown = false;
  expect(await call()).toEqual(worked);
});

it('tells the agent that the sign-in has ended', async () => {
  await add('sign-in');
  await signIn();
  const { call } = await connect();
  const version = mcp.agents.versionFor(agentId);
  service.endSignIns();
  expect(await call()).toEqual(failed('sign in to it again'));
  expect(current()).toBeNull();
  expect(mcp.agents.versionFor(agentId)).not.toBe(version);
  expect(await mcp.agents.open(agentId)).toMatchObject({
    servers: [],
    needingSignIn: ['murr-shop'],
  });

  await signIn();
  expect(await call()).toEqual(worked);
  mcp.signIns.signOut(serverId);
  expect(await call()).toEqual(failed('sign in to it again'));
});

it('does not bring back a sign-in the user has ended meanwhile', async () => {
  await add('sign-in');
  service.settings.lifetimeSeconds = 1;
  await signIn();
  const { call } = await connect();
  await new Promise((resolve) => setTimeout(resolve, 1_050));
  const renewal = Promise.withResolvers<void>();
  service.serviceIsReady = renewal.promise;
  const answer = call();
  await vi.waitFor(() => expect(service.renewals).toBe(1));
  mcp.signIns.signOut(serverId);
  renewal.resolve();
  expect(await answer).toEqual(failed('sign in to it again'));
  expect(current()).toBeNull();
});

it('takes the server away at once', async () => {
  await add('open');
  const { connection, call } = await connect();
  const waiting = call('wait');
  await vi.waitFor(() => expect(service.requests.at(-1)?.tool).toBe('wait'));
  save([]);
  expect(await waiting).toEqual(failed('taken this MCP server away'));
  expect(await call()).toEqual(failed('taken this MCP server away'));

  save([agentId]);
  expect(await call()).toEqual(worked);
  mcp.signIns.remove(serverId);
  expect(await call()).toEqual(failed('taken this MCP server away'));
  connection.close();
  await expect(call()).rejects.toThrow();
});

it('never follows the server to another address', async () => {
  await add('open', { headers: [key] });
  const { call } = await connect();
  const other = await new FakeMcpServer('open').start();
  service.settings.answer = { status: 307, headers: { location: other.url } };
  expect(await call()).toEqual(failed('moved to another address'));
  expect(other.requests).toEqual([]);
  other.stop();
});

it('serves only the session of the agent', async () => {
  await add('open');
  const { url, headers } = await connect();
  const statusOf = (changed: Record<string, string>, address = url) =>
    new Promise((resolve, reject) => {
      const outgoing = request(address, {
        method: 'POST',
        headers: { ...headers, ...changed },
      });
      outgoing.on('response', (response) => {
        response.resume();
        resolve(response.statusCode);
      });
      outgoing.on('error', reject);
      outgoing.end('{"jsonrpc":"2.0","method":"a"}');
    });
  const { port } = new URL(url);

  expect(await statusOf({})).toBe(202);
  expect(await statusOf({ Authorization: 'Bearer foreign' })).toBe(403);
  expect(await statusOf({ Origin: 'https://evil.example.com' })).toBe(403);
  expect(await statusOf({ 'Sec-Fetch-Site': 'cross-site' })).toBe(403);
  expect(await statusOf({ Host: `evil.example.com:${port}` })).toBe(403);
});

it('gives the program with its full path', async () => {
  const save = (command: string) =>
    mcp.signIns.save({
      serverId,
      name: 'files',
      agentIds: [agentId],
      connection: {
        type: 'command',
        command,
        args: ['a'],
        env: [{ name: 'KEY', value: 'a' }],
      },
    });
  save('node');
  const connection = await mcp.agents.open(agentId);
  expect(connection.servers).toEqual([
    {
      type: 'stdio',
      name: 'murr-files',
      command: expect.stringMatching(/^\/.*node$/),
      args: ['a'],
      env: [{ name: 'KEY', value: 'a' }],
    },
  ]);
  expect(connection.hasLostProgram()).toBe(false);
  mcp.signIns.remove(serverId);
  expect(connection.hasLostProgram()).toBe(true);

  save('no-such-program');
  expect(await mcp.agents.open(agentId)).toMatchObject({
    servers: [],
    notFound: ['murr-files'],
  });
});
