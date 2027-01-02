import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, expect, it } from 'vitest';

import { PermissionMode } from '@murr/contracts/server/agents';
import { RuntimeKind } from '@murr/contracts/server/machines';

import { KnownAgents } from '../application/known-agents.js';

import { AgentFoldersImpl } from './agent-folders.impl.js';

const agentId = crypto.randomUUID();
let home: string;
let root: string;
let agents: KnownAgents;
let folders: AgentFoldersImpl;

beforeEach(() => {
  Logger.overrideLogger(false);
  home = mkdtempSync(join(tmpdir(), 'murr-folders-'));
  root = join(home, 'Murr');
  agents = new KnownAgents();
  folders = new AgentFoldersImpl(root, agents);
});

afterEach(() => rmSync(home, { recursive: true, force: true }));

const addAgentWith = (folder: string) =>
  agents.replace([
    {
      id: crypto.randomUUID(),
      name: 'Other',
      instructions: '',
      permissionMode: PermissionMode.Ask,
      runtimeKind: RuntimeKind.Codex,
      folders: [folder],
    },
  ]);

it('gives an agent the same folder every time and deletes only it', async () => {
  const folder = await folders.provide(agentId);
  const other = await folders.provide(crypto.randomUUID());
  writeFileSync(join(folder, 'note'), 'mine');
  expect(await folders.provide(agentId)).toBe(folder);

  await folders.delete(agentId);
  await folders.delete(agentId);

  expect(existsSync(folder)).toBe(false);
  expect(existsSync(other)).toBe(true);
});

it('does not follow links out of the folder', async () => {
  const project = join(home, 'project');
  mkdirSync(project);
  writeFileSync(join(project, 'code'), 'precious');
  const folder = await folders.provide(agentId);
  symlinkSync(project, join(folder, 'link'));

  await folders.delete(agentId);

  expect(existsSync(join(project, 'code'))).toBe(true);
});

it('keeps a folder in which another agent works', async () => {
  const folder = await folders.provide(agentId);
  const project = join(folder, '..project');
  mkdirSync(project);
  const link = join(home, 'link');
  symlinkSync(project, link);

  for (const path of [project, link, folder]) {
    addAgentWith(path);
    await folders.delete(agentId);
    expect(existsSync(project)).toBe(true);
  }

  addAgentWith(home);
  await folders.delete(agentId);
  expect(existsSync(folder)).toBe(false);
});

it('finishes a deletion that was interrupted', async () => {
  const leftover = join(root, `.deleted-${agentId}`);
  mkdirSync(leftover, { recursive: true });
  writeFileSync(join(leftover, 'note'), 'mine');

  await folders.delete(agentId);

  expect(existsSync(leftover)).toBe(false);
});

it.each(['..', '', '../other', '/'])(
  'never deletes by the id "%s"',
  async (id) => {
    await expect(folders.delete(id)).rejects.toThrow();
    expect(existsSync(home)).toBe(true);
  },
);
