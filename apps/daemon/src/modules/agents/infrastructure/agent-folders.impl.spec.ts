import {
  chmodSync,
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
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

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

afterEach(() => {
  vi.restoreAllMocks();
  rmSync(home, { recursive: true, force: true });
});

/** Папка может быть и у удалённого агента, и у агента другой машины. */
const addProject = (folder: string) => agents.replace([], [folder]);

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

it('keeps a folder with a project inside, whoever it was added to', async () => {
  const folder = await folders.provide(agentId);
  const project = join(folder, '..project');
  mkdirSync(project);
  const link = join(home, 'link');
  symlinkSync(project, link);
  const linkInside = join(folder, 'link');
  symlinkSync(home, linkInside);

  for (const path of [project, link, folder, `${folder}/`, linkInside]) {
    addProject(path);
    await folders.delete(agentId);
    expect(existsSync(project)).toBe(true);
  }

  addProject(home);
  await folders.delete(agentId);
  expect(existsSync(folder)).toBe(false);
});

it.each([
  ['behind a closed folder', () => join(home, 'closed', 'project')],
  ['behind a file', () => join(home, 'file', 'project')],
  ['in a loop of links', () => join(home, 'loop')],
  ['behind a name that is too long', () => join(home, 'x'.repeat(300))],
  ['on a computer with Windows', () => `C:\\${'Проект'.repeat(30)}`],
])('deletes a folder when a project is %s elsewhere', async (_, locate) => {
  const folder = await folders.provide(agentId);
  mkdirSync(join(home, 'closed', 'project'), { recursive: true });
  chmodSync(join(home, 'closed'), 0);
  writeFileSync(join(home, 'file'), '');
  symlinkSync(join(home, 'loop'), join(home, 'loop'));
  addProject(locate());

  await folders.delete(agentId);

  expect(existsSync(folder)).toBe(false);
  chmodSync(join(home, 'closed'), 0o700);
});

it('leaves the folder alone when the deletion has been cancelled', async () => {
  const folder = await folders.provide(agentId);

  const deletion = folders.delete(agentId, AbortSignal.abort());

  await expect(deletion).rejects.toThrow();
  expect(existsSync(folder)).toBe(true);
});

it('neither deletes nor reports a folder when it cannot look inside', async () => {
  const folder = await folders.provide(agentId);
  const closed = join(folder, 'closed');
  mkdirSync(closed);
  const link = join(home, 'link');
  symlinkSync(closed, link);
  chmodSync(closed, 0);
  addProject(join(link, 'project'));

  await expect(folders.delete(agentId)).rejects.toThrow('cannot tell');

  expect(existsSync(folder)).toBe(true);
  chmodSync(closed, 0o700);
});

it('deletes a folder when the project is not on this machine', async () => {
  const folder = await folders.provide(agentId);
  addProject('/nowhere/project');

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
