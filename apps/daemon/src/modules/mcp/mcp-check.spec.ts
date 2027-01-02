import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, expect, it } from 'vitest';

import { FakeMcpServer } from './testing/fake-mcp-server.js';
import { connectionTo, openMcp } from './testing/open-mcp.js';

const serverId = crypto.randomUUID();
const key = { name: 'X-Key', value: 'very-secret' };
let directory: string;
let mcp: ReturnType<typeof openMcp>;

beforeEach(() => {
  Logger.overrideLogger(false);
  directory = mkdtempSync(join(tmpdir(), 'murr-mcp-'));
  mcp = openMcp(directory);
});

afterEach(() => rmSync(directory, { recursive: true }));

const check = (
  connection: Parameters<typeof mcp.servers.save>[0]['connection'],
) =>
  mcp.connections.check(
    mcp.servers.save({ serverId, name: 'shop', agentIds: [], connection }),
  );
const run = (script: string) => {
  const path = join(directory, 'server.mjs');
  writeFileSync(path, script);
  return check({
    type: 'command',
    command: 'node',
    args: [path],
    env: [{ name: 'KEY', value: key.value }],
  });
};

it('shows the tools of a server with an address', async () => {
  const service = await new FakeMcpServer({ key: key.value }).start();
  expect(await check(connectionTo(service.url, { headers: [key] }))).toEqual({
    result: 'works',
    tools: [
      { name: 'secret_word', description: 'Returns the secret word' },
      { name: 'delete_order', description: 'Deletes an order' },
      { name: 'wait', description: 'Answers when it is told to' },
    ],
    details: null,
  });
  const wrong = { ...key, value: 'wrong' };
  expect(
    await check(connectionTo(service.url, { headers: [wrong] })),
  ).toMatchObject({ result: 'key-refused' });

  service.settings.answer = { status: 400, body: { error: key.value } };
  const failed = await check(connectionTo(service.url, { headers: [key] }));
  expect(failed.result).toBe('failed');
  expect(failed.details).toContain('400');
  expect(failed.details).not.toContain(key.value);

  const { url } = service;
  service.stop();
  expect(await check(connectionTo(url))).toMatchObject({
    result: 'unreachable',
  });
});

it('notices that the server asks to sign in', async () => {
  const service = await new FakeMcpServer('sign-in').start();
  expect(await check(connectionTo(service.url))).toMatchObject({
    result: 'sign-in-needed',
  });
  expect(mcp.servers.find(serverId)?.connection).toMatchObject({
    asksToSignIn: true,
  });
  service.stop();
});

it('shows the tools of a program', async () => {
  const answers = {
    initialize: {
      protocolVersion: '2025-06-18',
      capabilities: { tools: {} },
      serverInfo: { name: 'a', version: '1' },
    },
    'tools/list': {
      tools: [{ name: 'read', inputSchema: { type: 'object' } }],
    },
  };
  expect(
    await run(`
      import { createInterface } from 'node:readline';
      const answers = ${JSON.stringify(answers)};
      for await (const line of createInterface({ input: process.stdin })) {
        const { id, method } = JSON.parse(line);
        const result = answers[method];
        if (result) console.log(JSON.stringify({ jsonrpc: '2.0', id, result }));
      }`),
  ).toEqual({
    result: 'works',
    tools: [{ name: 'read', description: null }],
    details: null,
  });
});

it('shows why a program has ended, without its keys', async () => {
  const { result, details } = await run(
    `console.error('The key', process.env.KEY, 'is wrong'); process.exit(1);`,
  );
  expect(result).toBe('failed');
  expect(details).toBe('The key [hidden] is wrong');

  expect(
    await check({ type: 'command', command: 'no-such', args: [], env: [] }),
  ).toMatchObject({ result: 'command-not-found' });
});
