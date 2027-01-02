import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { PermissionMode } from '@murr/contracts/server/agents';
import {
  RuntimeKind,
  type MachineAgentDto,
  type OfferAgentsDto,
} from '@murr/contracts/server/machines';

import { AgentsStoreImpl } from '../infrastructure/agents-store.impl.js';

import { AgentsMemory } from './agents-memory.js';
import { KnownAgents } from './known-agents.js';

const machineId = crypto.randomUUID();
const accountId = crypto.randomUUID();
const createAgent = (): MachineAgentDto => ({
  id: crypto.randomUUID(),
  name: 'Kitty',
  description: 'Checks pull requests',
  instructions: 'Be brief.',
  permissionMode: PermissionMode.Auto,
  folders: ['/home/ann/murr'],
  runtimeKind: RuntimeKind.Codex,
  avatar: null,
});
const [kitty, tom] = [createAgent(), createAgent()];

let home: string;
let directory: string;
let path: string;

beforeEach(() => {
  Logger.overrideLogger(false);
  home = mkdtempSync(join(tmpdir(), 'murr-agents-'));
  directory = join(home, '.murr');
  path = join(directory, 'agents.json');
});
afterEach(() => rmSync(home, { recursive: true }));

/** Каждый вызов — новый запуск daemon. */
const start = (id = machineId) => {
  const known = new KnownAgents();
  const memory = new AgentsMemory(known, new AgentsStoreImpl(directory));
  const offers: OfferAgentsDto[] = [];
  memory.offers.subscribe((offer) => offers.push(offer));
  memory.open(id);
  const update = (
    agents: MachineAgentDto[],
    deletedAgentIds: string[] = [],
    account = accountId,
  ) =>
    memory.update(id, {
      agents,
      deletedAgentIds,
      projectFolders: ['/home/ann/murr'],
      accountId: account,
    });
  return { known, memory, offers, update };
};

const offeredIds = (offers: OfferAgentsDto[]) =>
  offers.map(({ agents }) => agents.map(({ id }) => id));

it('knows the agents and their permissions after a restart', () => {
  start().update([kitty]);

  const { known, offers } = start();

  expect(known.find(kitty.id)).toEqual(kitty);
  expect(known.projectFolders).toEqual(['/home/ann/murr']);
  expect(offers).toEqual([]);
});

it('lets only the user read the file and leaves nothing else', () => {
  start().update([kitty]);

  expect(statSync(path).mode & 0o777).toBe(0o600);
  expect(statSync(directory).mode & 0o777).toBe(0o700);
  expect(readdirSync(directory)).toEqual(['agents.json']);
});

it('obeys the permissions of the server once it is back', () => {
  start().update([kitty]);
  const { known, update } = start();
  const modes: PermissionMode[] = [];
  known.permissionModeOf(kitty.id).subscribe((mode) => modes.push(mode));

  update([{ ...kitty, permissionMode: PermissionMode.Ask }]);

  expect(modes).toEqual([PermissionMode.Auto, PermissionMode.Ask]);
  expect(start().known.find(kitty.id)?.permissionMode).toBe(PermissionMode.Ask);
});

it('erases the agents of another pairing', () => {
  start().update([kitty]);

  expect(start(crypto.randomUUID()).known.find(kitty.id)).toBeNull();
  expect(readdirSync(directory)).toEqual([]);
});

it('erases the agents of an unpaired machine', () => {
  const { known, memory, update } = start();
  update([kitty]);

  memory.forget();

  expect(known.find(kitty.id)).toBeNull();
  expect(readdirSync(directory)).toEqual([]);
});

it.each([
  ['damaged', () => '{"version": 1, "agen'],
  ['newer', (file: string) => file.replace('"version": 1', '"version": 2')],
  ['incomplete', (file: string) => file.replace('"auto"', '"everything"')],
])('waits for the server if the file is %s', (_, spoil) => {
  start().update([kitty]);
  writeFileSync(path, spoil(readFileSync(path, 'utf8')));

  const { known, offers, update } = start();
  expect(known.find(kitty.id)).toBeNull();

  update([tom]);
  expect(offers).toEqual([]);
  expect(start().known.find(tom.id)).toEqual(tom);
});

it('does not keep old permissions if the new ones cannot be saved', () => {
  const { known, update } = start();
  update([kitty]);
  // Временный файл записать не получится: на его месте папка.
  mkdirSync(`${path}.tmp`);

  update([{ ...kitty, permissionMode: PermissionMode.Ask }]);

  expect(known.find(kitty.id)?.permissionMode).toBe(PermissionMode.Ask);
  expect(readdirSync(directory)).toEqual([]);
  expect(start().known.find(kitty.id)).toBeNull();
});

it('erases what an interrupted write has left', () => {
  start().update([kitty]);

  writeFileSync(`${path}.tmp`, '{"version": 1, "agen');
  const { memory } = start();
  expect(readdirSync(directory)).toEqual(['agents.json']);

  writeFileSync(`${path}.tmp`, '{"version": 1, "agen');
  memory.forget();
  expect(readdirSync(directory)).toEqual([]);
});

describe('when the server does not name an agent', () => {
  it('offers it until the server decides, also after a restart', () => {
    start().update([kitty, tom]);

    const first = start();
    first.update([tom]);
    expect(first.offers).toEqual([{ accountId, agents: [kitty] }]);
    expect(first.known.find(kitty.id)).toBeNull();

    const second = start();
    expect(second.known.find(kitty.id)).toBeNull();
    second.update([tom]);
    expect(offeredIds(second.offers)).toEqual([[kitty.id]]);
    second.memory.settle([kitty.id]);
    second.update([tom]);
    expect(second.offers).toHaveLength(1);
  });

  it('works with it again once the server has taken it back', () => {
    const { known, offers, update } = start();
    update([kitty]);
    update([]);
    update([kitty]);

    expect(known.find(kitty.id)).toEqual(kitty);
    expect(offers).toHaveLength(1);
  });

  it('does not offer a deleted agent', () => {
    const { offers, update } = start();
    update([kitty, tom]);

    update([tom], [kitty.id]);
    update([tom]);

    expect(offers).toEqual([]);
  });

  it('does not offer the agents of another account', () => {
    const { offers, update } = start();
    update([kitty]);

    update([], [], crypto.randomUUID());

    expect(offers).toEqual([]);
  });
});
