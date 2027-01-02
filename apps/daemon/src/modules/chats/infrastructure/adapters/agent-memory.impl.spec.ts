import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, expect, it } from 'vitest';

import { ChatsErrorCode } from '@murr/contracts/daemon/chats';
import type { MachineAgentDto } from '@murr/contracts/server/machines';

import { KnownAgents, type AgentFolders } from '../../../agents/index.js';

import { AgentMemoryImpl } from './agent-memory.impl.js';

const agentId = crypto.randomUUID();
const file = 'MEMORY.md';
let root: string;
let memory: AgentMemoryImpl;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'murr-agent-'));
  const agents = new KnownAgents();
  agents.replace([{ id: agentId } as MachineAgentDto]);
  memory = new AgentMemoryImpl(agents, {
    provide: async () => root,
  } as unknown as AgentFolders);
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

it('saves from the text the user started with', async () => {
  const empty = await memory.load({ agentId, file });
  expect(empty).toEqual({ text: '', hash: null });

  const first = await memory.save({
    agentId,
    file,
    text: 'Tea',
    baseHash: null,
  });
  expect(await memory.load({ agentId, file })).toEqual({
    text: 'Tea',
    hash: first.hash,
  });

  const erased = await memory.save({
    agentId,
    file,
    text: '',
    baseHash: first.hash,
  });
  expect(erased).toEqual({ hash: null });
  expect(await memory.list(agentId)).toEqual([]);
});

it('does not replace what has changed, but takes the same command twice', async () => {
  const command = { agentId, file, text: 'Tea', baseHash: null };
  const saved = await memory.save(command);
  await expect(memory.save(command)).resolves.toEqual(saved);

  await expect(
    memory.save({ ...command, text: 'Coffee' }),
  ).rejects.toMatchObject({ code: ChatsErrorCode.MemoryChanged });
  expect((await memory.load({ agentId, file })).text).toBe('Tea');
});

it('rejects an agent that is not here and a text over the limit', async () => {
  await expect(memory.list(crypto.randomUUID())).rejects.toMatchObject({
    code: ChatsErrorCode.AgentNotFound,
  });
  await expect(
    memory.save({ agentId, file, text: 'a'.repeat(9000), baseHash: null }),
  ).rejects.toMatchObject({ code: ChatsErrorCode.MemoryTooLarge });
});
