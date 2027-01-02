import { Logger } from '@nestjs/common';
import {
  BehaviorSubject,
  firstValueFrom,
  NEVER,
  Subject,
  throwError,
} from 'rxjs';
import { beforeEach, expect, it, vi } from 'vitest';

import { KnownAgents } from '../../../agents/index.js';
import type { Chats, LocalClients } from '../../../chats/index.js';
import type {
  OpenRuntimeSessionUseCase,
  UpdateRuntimeUseCase,
  WatchRuntimesUseCase,
} from '../../../runtime/index.js';
import type { KeepMurrUpdatedUseCase } from '../../../update/index.js';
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
  isAcquired: true,
  acquire: vi.fn<DaemonLock['acquire']>(),
  release: vi.fn<DaemonLock['release']>(),
};
const updates = {
  status: new BehaviorSubject(null),
  start: vi.fn<KeepMurrUpdatedUseCase['start']>(),
  checkNow: vi.fn<KeepMurrUpdatedUseCase['checkNow']>(),
};
const watchRuntimes = {
  runtimes: NEVER,
  start: vi.fn<WatchRuntimesUseCase['start']>(),
};
const updateRuntime = {
  execute: vi.fn<UpdateRuntimeUseCase['execute']>(),
  stop: vi.fn<UpdateRuntimeUseCase['stop']>(),
};
const isWorking = new BehaviorSubject(false);
const isUpdating = new BehaviorSubject(false);
const agents = new KnownAgents();
const chats = {
  open: vi.fn<Chats['open']>(),
  close: vi.fn<Chats['close']>(),
  deleteAgent: vi.fn<Chats['deleteAgent']>(),
  deleteAll: vi.fn<Chats['deleteAll']>(),
};
const localClients = {
  start: vi.fn<LocalClients['start']>(),
  stop: vi.fn<LocalClients['stop']>(),
};
const keepMachineOnline = new KeepMachineOnlineUseCase(
  pairingStore,
  lock,
  server,
  updates as unknown as KeepMurrUpdatedUseCase,
  watchRuntimes as unknown as WatchRuntimesUseCase,
  { ...updateRuntime, isUpdating } as unknown as UpdateRuntimeUseCase,
  { isWorking } as unknown as OpenRuntimeSessionUseCase,
  agents,
  chats as unknown as Chats,
  localClients as unknown as LocalClients,
);

const start = () => {
  const stop = new AbortController();
  return { finished: keepMachineOnline.execute(stop.signal), stop };
};

beforeEach(() => {
  Logger.overrideLogger(false);
  vi.resetAllMocks();
  pairingStore.load.mockResolvedValue(machine);
  updates.start.mockImplementation(() => NEVER.subscribe());
  watchRuntimes.start.mockImplementation(() => NEVER.subscribe());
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
  expect(chats.deleteAll).toHaveBeenCalledBefore(pairingStore.delete);
});

it('keeps the key of an unpaired machine until its chats are deleted', async () => {
  chats.deleteAll.mockRejectedValue(new Error('busy'));
  server.connect.mockReturnValue(throwError(() => new MachineUnpaired()));

  const { finished, stop } = start();
  await vi.waitFor(() => expect(chats.deleteAll).toHaveBeenCalled());
  stop.abort();
  await finished;

  expect(pairingStore.delete).not.toHaveBeenCalled();
  expect(lock.release).toHaveBeenCalledOnce();
});

it('confirms a deleted agent only when nothing is left of it', async () => {
  const [gone, stuck] = [crypto.randomUUID(), crypto.randomUUID()];
  chats.deleteAgent.mockImplementation(async (id) => id === gone);
  server.connect.mockReturnValue(NEVER);
  const { finished, stop } = start();
  await vi.waitFor(() => expect(server.connect).toHaveBeenCalled());
  const { deletedAgents, onAgents } = server.connect.mock.lastCall![1];
  const confirmed: string[] = [];
  deletedAgents.subscribe((id) => confirmed.push(id));

  onAgents({ agents: [], deletedAgentIds: [stuck, gone], projectFolders: [] });
  await vi.waitFor(() => expect(confirmed).toEqual([gone]));

  stop.abort();
  await finished;
});

it('updates Murr only while neither agents nor runtimes are busy', async () => {
  server.connect.mockReturnValue(NEVER);
  const { finished, stop } = start();
  await vi.waitFor(() => expect(updates.start).toHaveBeenCalled());
  const isBusy = updates.start.mock.lastCall![0];

  expect(await firstValueFrom(isBusy)).toBe(false);
  isWorking.next(true);
  expect(await firstValueFrom(isBusy)).toBe(true);
  isWorking.next(false);
  isUpdating.next(true);
  expect(await firstValueFrom(isBusy)).toBe(true);
  isUpdating.next(false);

  stop.abort();
  await finished;
});

it('closes the chats before another daemon may open them', async () => {
  const closed = Promise.withResolvers<void>();
  chats.close.mockReturnValue(closed.promise);
  server.connect.mockReturnValue(NEVER);
  const { finished, stop } = start();
  await vi.waitFor(() =>
    expect(chats.open).toHaveBeenCalledWith(machine.id, lock),
  );

  stop.abort();
  await vi.waitFor(() => expect(chats.close).toHaveBeenCalledOnce());
  expect(lock.release).not.toHaveBeenCalled();

  closed.resolve();
  await finished;
  expect(lock.release).toHaveBeenCalledOnce();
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

  expect(server.connect).toHaveBeenLastCalledWith(
    replacement,
    expect.anything(),
  );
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

  expect(server.connect).toHaveBeenLastCalledWith(
    replacement,
    expect.anything(),
  );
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

it('looks for an update when the server speaks another protocol', async () => {
  const connection = new Subject<void>();
  server.connect.mockReturnValue(connection);
  const { finished, stop } = start();
  await vi.waitFor(() => expect(connection.observed).toBe(true));

  server.connect.mock.lastCall?.[1].onUnsupportedProtocol();

  expect(updates.checkNow).toHaveBeenCalledOnce();
  stop.abort();
  await finished;
});

it('stops the background work once it is not online anymore', async () => {
  server.connect.mockReturnValue(throwError(() => new Error('bug')));

  await expect(start().finished).rejects.toThrow('bug');

  expect(updates.start.mock.results[0]?.value.closed).toBe(true);
  expect(watchRuntimes.start.mock.results[0]?.value.closed).toBe(true);
});

it('does not let another daemon start until runtime updates have stopped', async () => {
  const updatesStopped = Promise.withResolvers<void>();
  updateRuntime.stop.mockReturnValue(updatesStopped.promise);
  server.connect.mockReturnValue(NEVER);
  const { finished, stop } = start();

  stop.abort();
  await vi.waitFor(() => expect(updateRuntime.stop).toHaveBeenCalledOnce());
  expect(lock.release).not.toHaveBeenCalled();

  updatesStopped.resolve();
  await finished;
  expect(lock.release).toHaveBeenCalledOnce();
});
