import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { PairingUnreadable } from '../../application/exceptions/index.js';
import { Machine } from '../../domain/entities/index.js';
import { MachineKey } from '../../domain/value-objects/index.js';

import { PairingStoreImpl } from './pairing-store.impl.js';

let directory: string;
let pairingStore: PairingStoreImpl;

const createMachine = () =>
  new Machine({
    id: crypto.randomUUID(),
    name: 'home-pc',
    serverUrl: 'https://murr.test',
    key: MachineKey.generate(),
    accountId: null,
  });

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'murr-'));
  pairingStore = new PairingStoreImpl(join(directory, 'home'));
});

afterEach(() => rm(directory, { recursive: true }));

it('finds nothing before pairing', async () => {
  expect(await pairingStore.load()).toBeNull();
});

it('restores the saved machine with its key', async () => {
  const machine = createMachine();
  await pairingStore.save(machine);

  const restored = await pairingStore.load();

  expect(restored).toMatchObject({ id: machine.id, name: machine.name });
  expect(restored?.key.publicKey).toBe(machine.key.publicKey);
});

it('reads a pairing without an account and remembers it once known', async () => {
  const machine = createMachine();
  await pairingStore.save(machine);
  const path = join(directory, 'home', 'machine.json');
  const { accountId: _, ...old } = JSON.parse(await readFile(path, 'utf8'));
  await writeFile(path, JSON.stringify(old));
  expect((await pairingStore.load())?.accountId).toBeNull();

  const accountId = crypto.randomUUID();
  await pairingStore.rememberAccount(machine, accountId);
  await pairingStore.rememberAccount(machine, crypto.randomUUID());
  expect((await pairingStore.load())?.accountId).toBe(accountId);

  const replacement = createMachine();
  await pairingStore.save(replacement);
  await pairingStore.rememberAccount(machine, accountId);
  expect(await pairingStore.load()).toMatchObject({
    id: replacement.id,
    accountId: null,
  });
});

it('does not write an account over a pairing that came meanwhile', async () => {
  const machine = createMachine();
  const replacement = createMachine();
  await pairingStore.save(replacement);
  vi.spyOn(pairingStore, 'load').mockResolvedValueOnce(machine);

  await pairingStore.rememberAccount(machine, crypto.randomUUID());

  expect(await pairingStore.load()).toMatchObject({ id: replacement.id });
  expect(await readdir(join(directory, 'home'))).toEqual(['machine.json']);
});

it.each(['{"id":', '{}'])('reports a damaged pairing: %s', async (content) => {
  await mkdir(join(directory, 'home'));
  await writeFile(join(directory, 'home', 'machine.json'), content);

  await expect(pairingStore.load()).rejects.toThrow(PairingUnreadable);
});

it.skipIf(process.platform === 'win32')(
  'keeps the private key readable only by its owner',
  async () => {
    await pairingStore.save(createMachine());

    const { mode } = await stat(join(directory, 'home', 'machine.json'));

    expect(mode & 0o777).toBe(0o600);
  },
);

it('removes only the machine it was asked to', async () => {
  const replaced = createMachine();
  const current = createMachine();
  await pairingStore.save(current);

  await pairingStore.delete(replaced);
  expect((await pairingStore.load())?.id).toBe(current.id);

  await pairingStore.delete(current);
  expect(await pairingStore.load()).toBeNull();
});
