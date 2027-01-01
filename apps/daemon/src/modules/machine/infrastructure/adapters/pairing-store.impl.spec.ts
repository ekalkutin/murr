import { mkdtemp, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, expect, it } from 'vitest';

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
