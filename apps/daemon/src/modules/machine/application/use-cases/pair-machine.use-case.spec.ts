import { Logger } from '@nestjs/common';
import { beforeEach, expect, it, vi } from 'vitest';

import type { ChatStorage } from '../../../chats/index.js';
import { Machine } from '../../domain/entities/index.js';
import { MachineKey } from '../../domain/value-objects/index.js';
import {
  DaemonAlreadyRunning,
  MachineAlreadyPaired,
  PairingFailed,
  PairingUnreadable,
} from '../exceptions/index.js';
import type {
  DaemonLock,
  PairingApi,
  PairingStore,
  ServerConnection,
} from '../ports/index.js';

import { PairMachineUseCase } from './pair-machine.use-case.js';

const previous = new Machine({
  id: crypto.randomUUID(),
  name: 'old-pc',
  serverUrl: 'https://murr.test',
  key: MachineKey.generate(),
});
const machineId = crypto.randomUUID();

const pairingStore = {
  load: vi.fn<PairingStore['load']>(),
  save: vi.fn<PairingStore['save']>(),
  delete: vi.fn<PairingStore['delete']>(),
};
const pairingApi = { pair: vi.fn<PairingApi['pair']>() };
const server = {
  connect: vi.fn<ServerConnection['connect']>(),
  unpair: vi.fn<ServerConnection['unpair']>(),
};
const lock = {
  isAcquired: true,
  acquire: vi.fn<DaemonLock['acquire']>(),
  release: vi.fn<DaemonLock['release']>(),
};
const chats = {
  open: vi.fn<ChatStorage['open']>(),
  delete: vi.fn<ChatStorage['delete']>(),
};
const pairMachine = new PairMachineUseCase(
  pairingStore,
  pairingApi,
  server,
  lock,
  chats,
);

const pair = (replace: boolean) =>
  pairMachine.execute({
    code: 'ABCD-2345',
    name: 'new-pc',
    serverUrl: 'https://murr.test',
    replace,
  });

const expectSaved = () =>
  expect(pairingStore.save).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ id: machineId, name: 'new-pc' }),
  );

beforeEach(() => {
  Logger.overrideLogger(false);
  vi.resetAllMocks();
  pairingStore.load.mockResolvedValue(previous);
  pairingApi.pair.mockResolvedValue({ machineId });
});

it('keeps the previous pairing unless asked to replace it', async () => {
  await expect(pair(false)).rejects.toThrow(MachineAlreadyPaired);

  expect(pairingApi.pair).not.toHaveBeenCalled();
});

it('unpairs the replaced machine once the new one is saved', async () => {
  await pair(true);

  expect(server.unpair).toHaveBeenCalledExactlyOnceWith(previous);
  expect(pairingStore.save).toHaveBeenCalledBefore(server.unpair);
});

it('deletes the chats of the replaced machine under the lock', async () => {
  await pair(true);

  expect(chats.delete).toHaveBeenCalledExactlyOnceWith(lock);
  expect(pairingStore.save).toHaveBeenCalledBefore(chats.delete);
  expect(lock.acquire).toHaveBeenCalledBefore(chats.delete);
  expect(lock.release).toHaveBeenCalledOnce();
});

it('leaves the chats to a daemon that is running', async () => {
  lock.acquire.mockRejectedValue(new DaemonAlreadyRunning());

  await pair(true);

  expect(chats.delete).not.toHaveBeenCalled();
  expect(lock.release).not.toHaveBeenCalled();
});

it('pairs even if the old chats cannot be deleted now', async () => {
  chats.delete.mockImplementation(() => {
    throw new Error('busy');
  });

  await pair(true);

  expectSaved();
  expect(lock.release).toHaveBeenCalledOnce();
});

it('keeps the chats when nothing was replaced', async () => {
  pairingStore.load.mockResolvedValue(null);

  await pair(false);

  expect(chats.delete).not.toHaveBeenCalled();
});

it('does not unpair the previous machine when pairing fails', async () => {
  pairingApi.pair.mockRejectedValue(new Error('offline'));

  await expect(pair(true)).rejects.toThrow('offline');

  expect(server.unpair).not.toHaveBeenCalled();
});

it('pairs even if the previous machine cannot be unpaired', async () => {
  server.unpair.mockRejectedValue(new Error('offline'));

  await pair(true);

  expectSaved();
});

it('replaces a damaged pairing only when asked', async () => {
  pairingStore.load.mockRejectedValue(new PairingUnreadable('machine.json'));

  await expect(pair(false)).rejects.toThrow(PairingUnreadable);
  await pair(true);

  expectSaved();
});

it('unpairs the new machine when its key cannot be saved', async () => {
  pairingStore.save.mockRejectedValue(new Error('disk is full'));

  await expect(pair(true)).rejects.toThrow(PairingFailed);

  expect(server.unpair).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ id: machineId }),
  );
});
