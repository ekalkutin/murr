import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  InMemoryTransport,
  McpServer,
  type JSONRPCMessage,
} from '@modelcontextprotocol/server';
import { afterEach, beforeEach, expect, it } from 'vitest';

import { MemoryFolder } from './memory-folder.js';
import { registerUpdateMemory } from './register-update-memory.js';

type Result = { isError?: boolean; content: [{ text: string }] };

let agentFolder: string;
let call: (input: object) => Promise<Result>;

beforeEach(async () => {
  agentFolder = mkdtempSync(join(tmpdir(), 'murr-agent-'));
  const server = new McpServer({ name: 'murr', version: '1' });
  registerUpdateMemory(server, agentFolder);
  const [runtime, transport] = InMemoryTransport.createLinkedPair();
  const answers = new Map<unknown, (result: Result) => void>();
  runtime.onmessage = (message) => {
    if ('result' in message) answers.get(message.id)?.(message.result as never);
  };
  await server.connect(transport);
  await runtime.start();

  let id = 0;
  const request = (method: string, params: object) =>
    new Promise<Result>((resolve) => {
      answers.set(++id, resolve);
      void runtime.send({
        jsonrpc: '2.0',
        id,
        method,
        params,
      } as JSONRPCMessage);
    });
  await request('initialize', {
    protocolVersion: '2025-06-18',
    capabilities: {},
    clientInfo: { name: 'runtime', version: '1' },
  });
  call = (input) =>
    request('tools/call', { name: 'update_memory', arguments: input });
});

afterEach(() => rmSync(agentFolder, { recursive: true, force: true }));

it('adds to the main file unless a topic is named', async () => {
  await call({ newText: '- Likes tea' });
  const { content } = await call({ file: 'build.md', newText: 'Run pnpm' });

  expect(content[0].text).toBe('Saved. build.md takes 9 of 32768 bytes.');
  expect(new MemoryFolder(agentFolder).readMain()).toEqual({
    text: '- Likes tea\n',
    topics: ['build.md'],
  });
});

it('tells the agent what is wrong', async () => {
  for (const [input, message] of [
    [{ file: '../a.md', newText: 'a' }, 'is not a name'],
    [{ oldText: 'Milk', newText: '' }, 'oldText is not in the file'],
    [{ newText: 'a'.repeat(9000) }, 'the limit is 8192'],
  ] as const) {
    const { isError, content } = await call(input);
    expect(isError).toBe(true);
    expect(content[0].text).toContain(message);
  }
});
