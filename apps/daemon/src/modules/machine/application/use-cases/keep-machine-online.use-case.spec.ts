import { Logger } from '@nestjs/common';
import { Subject, throwError } from 'rxjs';
import { beforeEach, expect, it, vi } from 'vitest';

import { Machine } from '../../domain/entities/index.js';
import { MachineKey } from '../../domain/value-objects/index.js';
import {
  DaemonAlreadyRunning,
  MachineConnectedElsewhere,
  MachineNotPaired,
  MachineUnpaired,
} from '../exceptions/index.js';
import type {
  DaemonLock,
  PairingStore,
  ServerConnection,
} from '../ports/index.js';

import { KeepMachineOnlineUseCase } from './keep-machine-online.use-case.js';

const createMachine = () =>
  new Machine({
    id: crypto.randomUUID(),
    name: 'home-pc',
    serverUrl: 'https://murr.test',
    key: MachineKey.generate(),
  });
const machine = createMachine();

const pairingStore = {
  load: vi.fn<PairingStore['load']>(),
  save: vi.fn<PairingStore['save']>(),
  delete: vi.fn<PairingStore['delete']>(),
};
const server = {
  connect: vi.fn<ServerConnection['connect']>(),
  unpair: vi.fn<ServerConnection['unpair']>(),
};
const lock = {
  acquire: vi.fn<DaemonLock['acquire']>(),
  release: vi.fn<DaemonLock['release']>(),
};
const keepMachineOnline = new KeepMachineOnlineUseCase(
  pairingStore,
  lock,
  server,
);

const start = () => {
  const stop = new AbortController();
  return { finished: keepMachineOnline.execute(stop.signal), stop };
};

beforeEach(() => {
  Logger.overrideLogger(false);
  vi.resetAllMocks();
  pairingStore.load.mockResolvedValue(machine);
});

it('requires pairing first', async () => {
  pairingStore.load.mockResolvedValue(null);

  await expect(start().finished).rejects.toThrow(MachineNotPaired);
});

it('does not connect while another daemon is running', async () => {
  lock.acquire.mockRejectedValue(new DaemonAlreadyRunning());

  await expect(start().finished).rejects.toThrow(DaemonAlreadyRunning);

  expect(server.connect).not.toHaveBeenCalled();
  expect(lock.release).not.toHaveBeenCalled();
});

it('forgets the pairing once the server drops it', async () => {
  pairingStore.load.mockResolvedValueOnce(machine).mockResolvedValue(null);
  server.connect.mockReturnValue(throwError(() => new MachineUnpaired()));

  await start().finished;

  expect(pairingStore.delete).toHaveBeenCalledWith(machine);
});

it('switches to the machine that replaced the unpaired one', async () => {
  const replacement = createMachine();
  const connection = new Subject<void>();
  pairingStore.load
    .mockResolvedValueOnce(machine)
    .mockResolvedValue(replacement);
  server.connect
    .mockReturnValueOnce(throwError(() => new MachineUnpaired()))
    .mockReturnValue(connection);

  const { finished, stop } = start();
  await vi.waitFor(() => expect(connection.observed).toBe(true));
  stop.abort();
  await finished;

  expect(server.connect).toHaveBeenLastCalledWith(replacement);
  expect(lock.release).toHaveBeenCalledOnce();
});

it('gives way to a copy of this machine and keeps the pairing', async () => {
  server.connect.mockReturnValue(
    throwError(() => new MachineConnectedElsewhere()),
  );

  await start().finished;

  expect(server.connect).toHaveBeenCalledOnce();
  expect(pairingStore.delete).not.toHaveBeenCalled();
  expect(lock.release).toHaveBeenCalledOnce();
});

it('switches to the new pairing while the old machine is being unpaired', async () => {
  const replacement = createMachine();
  const connection = new Subject<void>();
  pairingStore.load
    .mockResolvedValueOnce(machine)
    .mockResolvedValue(replacement);
  server.connect
    .mockReturnValueOnce(throwError(() => new MachineConnectedElsewhere()))
    .mockReturnValue(connection);

  const { finished, stop } = start();
  await vi.waitFor(() => expect(connection.observed).toBe(true));
  stop.abort();
  await finished;

  expect(server.connect).toHaveBeenLastCalledWith(replacement);
});

it('does not hide unexpected errors', async () => {
  server.connect.mockReturnValue(throwError(() => new Error('bug')));

  await expect(start().finished).rejects.toThrow('bug');
  expect(lock.release).toHaveBeenCalledOnce();
});

it('disconnects when stopped', async () => {
  const connection = new Subject<void>();
  server.connect.mockReturnValue(connection);

  const { finished, stop } = start();
  await vi.waitFor(() => expect(connection.observed).toBe(true));
  stop.abort();
  await finished;

  expect(connection.observed).toBe(false);
  expect(lock.release).toHaveBeenCalledOnce();
});
