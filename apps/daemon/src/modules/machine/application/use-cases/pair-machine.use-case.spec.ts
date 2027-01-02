import { createPublicKey, verify } from 'node:crypto';

import { Logger } from '@nestjs/common';
import { beforeEach, expect, it, vi } from 'vitest';

import { DEFAULT_SERVER_URL } from '@murr/contracts/server/address';
import { machineRestorationText } from '@murr/contracts/server/machines';

import type { AgentsMemory } from '../../../agents/index.js';
import type { ChatStorage } from '../../../chats/index.js';
import type { McpServers } from '../../../mcp/index.js';
import { Machine } from '../../domain/entities/index.js';
import { MachineKey } from '../../domain/value-objects/index.js';
import {
  DaemonAlreadyRunning,
  PairingFailed,
  PairingUnconfirmed,
  PairingUnreadable,
  RestorationRefused,
  type RestorationRefusal,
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
  accountId: crypto.randomUUID(),
});
const machineId = crypto.randomUUID();

const pairingStore = {
  load: vi.fn<PairingStore['load']>(),
  save: vi.fn<PairingStore['save']>(),
  rememberAccount: vi.fn<PairingStore['rememberAccount']>(),
  delete: vi.fn<PairingStore['delete']>(),
};
const pairingApi = {
  pair: vi.fn<PairingApi['pair']>(),
  restore: vi.fn<PairingApi['restore']>(),
};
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
  path: '/home/ann/.config/murr/chats.db',
  open: vi.fn<ChatStorage['open']>(),
  delete: vi.fn<ChatStorage['delete']>(),
};
const mcpServers = { forget: vi.fn<McpServers['forget']>() };
const agents = { forget: vi.fn<AgentsMemory['forget']>() };
const pairMachine = new PairMachineUseCase(
  pairingStore,
  pairingApi,
  server,
  lock,
  chats,
  agents as unknown as AgentsMemory,
  mcpServers as unknown as McpServers,
);

const pair = (replace: boolean, serverUrl: string | null = null) =>
  pairMachine.execute({
    code: 'ABCD-2345',
    name: 'new-pc',
    serverUrl,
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
  pairingApi.restore.mockImplementation(async (_, { name }) => ({
    machineId: previous.id,
    name,
    isCodeAccepted: true,
  }));
});

it('keeps the machine and its chats when the server has moved', async () => {
  await pair(false, 'https://new.murr.test');

  expect(pairingStore.save).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({
      id: previous.id,
      key: previous.key,
      serverUrl: 'https://new.murr.test',
    }),
  );
  expect(pairingApi.pair).not.toHaveBeenCalled();
  expect(chats.delete).not.toHaveBeenCalled();
  expect(agents.forget).not.toHaveBeenCalled();
});

it('asks the server it is paired with unless told another one', async () => {
  await pair(false);
  expect(pairingApi.restore.mock.lastCall![0]).toBe(previous.serverUrl);

  pairingStore.load.mockResolvedValue(null);
  await pair(false);
  expect(pairingApi.pair.mock.lastCall![0]).toBe(DEFAULT_SERVER_URL);
});

it('keeps the name unless told another one', async () => {
  const params = { code: 'ABCD-2345', serverUrl: null, replace: false };

  const { machine } = await pairMachine.execute({ ...params, name: null });

  expect(machine.name).toBe('old-pc');
  expect(pairingApi.restore.mock.lastCall![1].name).toBe('old-pc');
});

it('tells when the code was wrong and keeps the name the server knows', async () => {
  pairingApi.restore.mockResolvedValue({
    machineId: previous.id,
    name: 'old-pc',
    isCodeAccepted: false,
  });

  const { machine, isCodeAccepted } = await pair(false);

  expect(isCodeAccepted).toBe(false);
  expect(machine.name).toBe('old-pc');
  expect(pairingStore.save).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ id: previous.id, name: 'old-pc' }),
  );
});

it('does not advise to unpair when a restoration gets no answer', async () => {
  pairingApi.restore.mockRejectedValue(new PairingUnconfirmed('murr.test'));

  await expect(pair(false)).rejects.toThrow('do not unpair');
  expect(pairingStore.save).not.toHaveBeenCalled();
});

it('brings back a machine the server has forgotten, with its chats', async () => {
  const accountId = previous.accountId!;
  pairingApi.restore.mockResolvedValue({
    machineId: previous.id,
    accountId,
    name: 'new-pc',
    isCodeAccepted: true,
  });

  await pair(false);

  const [, request] = pairingApi.restore.mock.lastCall!;
  expect(request).toMatchObject({
    machineId: previous.id,
    accountId,
    publicKey: previous.key.publicKey,
  });
  expect(
    verify(
      null,
      Buffer.from(machineRestorationText(previous.id, 'ABCD-2345', accountId)),
      createPublicKey({
        key: Buffer.from(request.publicKey, 'base64'),
        format: 'der',
        type: 'spki',
      }),
      Buffer.from(request.signature, 'base64'),
    ),
  ).toBe(true);
  expect(pairingStore.save).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ id: previous.id, key: previous.key, accountId }),
  );
  expect(pairingApi.pair).not.toHaveBeenCalled();
  expect(chats.delete).not.toHaveBeenCalled();
});

it.each<[RestorationRefusal, string | null, string]>([
  ['another-account', previous.accountId, 'created by another account'],
  ['another-account', null, 'began to remember the account'],
  ['not-restorable', null, 'was unpaired'],
  ['unsupported', null, previous.serverUrl],
])(
  'explains the refusal %s and keeps everything',
  async (refusal, accountId, reason) => {
    pairingStore.load.mockResolvedValue(
      new Machine({ ...previous, accountId }),
    );
    pairingApi.restore.mockRejectedValue(new RestorationRefused(refusal));

    const message = await pair(false).catch((error: Error) => error.message);

    expect(message).toContain(reason);
    expect(message).toContain(chats.path);
    expect(message).toContain('--replace');

    expect(pairingStore.save).not.toHaveBeenCalled();
    expect(chats.delete).not.toHaveBeenCalled();
  },
);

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
  expect(agents.forget).toHaveBeenCalledBefore(lock.release);
  expect(mcpServers.forget).toHaveBeenCalledBefore(lock.release);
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
