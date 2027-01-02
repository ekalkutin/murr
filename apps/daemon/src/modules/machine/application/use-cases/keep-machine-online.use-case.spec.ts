import { Logger } from '@nestjs/common';
import {
  BehaviorSubject,
  firstValueFrom,
  NEVER,
  Subject,
  throwError,
} from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PermissionMode } from '@murr/contracts/server/agents';
import {
  MachineUpdateStatus,
  RuntimeKind,
  type MachineAgentDto,
} from '@murr/contracts/server/machines';

import type { AgentsMemory } from '../../../agents/index.js';
import type { Chats, LocalClients } from '../../../chats/index.js';
import type { AllowedDevices, Links } from '../../../links/index.js';
import type { McpServers } from '../../../mcp/index.js';
import type {
  RuntimeSessions,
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
    accountId: null,
  });
const machine = createMachine();
const createAgent = (): MachineAgentDto => ({
  id: crypto.randomUUID(),
  name: 'Kitty',
  description: '',
  instructions: '',
  permissionMode: PermissionMode.Ask,
  folders: [],
  runtimeKind: RuntimeKind.Codex,
  avatar: null,
});

const pairingStore = {
  load: vi.fn<PairingStore['load']>(),
  save: vi.fn<PairingStore['save']>(),
  rememberAccount: vi.fn<PairingStore['rememberAccount']>(),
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
  status: new BehaviorSubject<MachineUpdateStatus | null>(null),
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
const isRunning = new BehaviorSubject(false);
const pause = vi.fn<RuntimeSessions['pause']>();
const isUpdating = new BehaviorSubject(false);
const mcpServers = {
  open: vi.fn<McpServers['open']>(),
  forget: vi.fn<McpServers['forget']>(),
};
const agents = {
  offers: NEVER,
  open: vi.fn<AgentsMemory['open']>(),
  update: vi.fn<AgentsMemory['update']>(),
  settle: vi.fn<AgentsMemory['settle']>(),
  forget: vi.fn<AgentsMemory['forget']>(),
};
const chats = {
  open: vi.fn<Chats['open']>(),
  close: vi.fn<Chats['close']>(),
  deleteAgent: vi.fn<Chats['deleteAgent']>(),
  deleteAll: vi.fn<Chats['deleteAll']>(),
  reopen: vi.fn<Chats['reopen']>(),
  restoreAgents: vi.fn<Chats['restoreAgents']>(),
};
const localClients = {
  start: vi.fn<LocalClients['start']>(),
  stop: vi.fn<LocalClients['stop']>(),
};
const devices = {
  open: vi.fn<AllowedDevices['open']>(),
  update: vi.fn<AllowedDevices['update']>(),
  forget: vi.fn<AllowedDevices['forget']>(),
};
const links = {
  open: vi.fn<Links['open']>(),
  close: vi.fn<Links['close']>(),
  answer: vi.fn<Links['answer']>(),
};
const keepMachineOnline = new KeepMachineOnlineUseCase(
  pairingStore,
  lock,
  server,
  updates as unknown as KeepMurrUpdatedUseCase,
  watchRuntimes as unknown as WatchRuntimesUseCase,
  { ...updateRuntime, isUpdating } as unknown as UpdateRuntimeUseCase,
  { isRunning, isWorking, pause } as unknown as RuntimeSessions,
  agents as unknown as AgentsMemory,
  mcpServers as unknown as McpServers,
  chats as unknown as Chats,
  localClients as unknown as LocalClients,
  devices as unknown as AllowedDevices,
  links as unknown as Links,
);

const start = () => {
  const stop = new AbortController();
  return { finished: keepMachineOnline.execute(stop.signal), stop };
};

beforeEach(() => {
  Logger.overrideLogger(false);
  vi.resetAllMocks();
  pairingStore.load.mockResolvedValue(machine);
  pairingStore.rememberAccount.mockResolvedValue();
  chats.restoreAgents.mockResolvedValue();
  updates.start.mockImplementation(() => NEVER.subscribe());
  watchRuntimes.start.mockImplementation(() => NEVER.subscribe());
});

it('opens direct links before the server answers', async () => {
  server.connect.mockReturnValue(NEVER);
  const { finished, stop } = start();

  await vi.waitFor(() => expect(server.connect).toHaveBeenCalled());
  expect(devices.open).toHaveBeenCalledExactlyOnceWith(machine.id);
  expect(links.open).toHaveBeenCalledWith(
    expect.objectContaining({
      id: machine.id,
      publicKey: machine.key.publicKey,
    }),
  );
  expect(links.close).not.toHaveBeenCalled();

  stop.abort();
  await finished;
  expect(links.close).toHaveBeenCalledOnce();
  expect(devices.forget).not.toHaveBeenCalled();
});

it('closes the links and forgets the devices of an unpaired machine', async () => {
  pairingStore.load.mockResolvedValueOnce(machine).mockResolvedValue(null);
  server.connect.mockReturnValue(throwError(() => new MachineUnpaired()));

  await start().finished;

  expect(links.close).toHaveBeenCalledBefore(chats.deleteAll);
  expect(devices.forget).toHaveBeenCalledOnce();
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
  expect(agents.forget).toHaveBeenCalledBefore(pairingStore.delete);
  expect(mcpServers.forget).toHaveBeenCalledBefore(pairingStore.delete);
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

it('recalls its agents without the server and touches none of them', async () => {
  server.connect.mockReturnValue(NEVER);

  const { finished, stop } = start();
  await vi.waitFor(() => expect(server.connect).toHaveBeenCalled());
  stop.abort();
  await finished;

  expect(agents.open).toHaveBeenCalledExactlyOnceWith(machine.id);
  expect(agents.open).toHaveBeenCalledBefore(chats.open);
  expect(chats.deleteAgent).not.toHaveBeenCalled();
  expect(chats.restoreAgents).not.toHaveBeenCalled();
  expect(agents.forget).not.toHaveBeenCalled();
});

it('confirms a deleted agent only when nothing is left of it', async () => {
  const accountId = crypto.randomUUID();
  const [gone, stuck] = [crypto.randomUUID(), crypto.randomUUID()];
  chats.deleteAgent.mockImplementation(async (id) => id === gone);
  server.connect.mockReturnValue(NEVER);
  const { finished, stop } = start();
  await vi.waitFor(() => expect(server.connect).toHaveBeenCalled());
  const { deletedAgents, onAgents } = server.connect.mock.lastCall![1];
  const confirmed: string[] = [];
  deletedAgents.subscribe((id) => confirmed.push(id));

  onAgents({
    agents: [],
    deletedAgentIds: [stuck, gone],
    projectFolders: [],
    accountId,
  });
  await vi.waitFor(() => expect(confirmed).toEqual([gone]));
  expect(pairingStore.rememberAccount).toHaveBeenCalledWith(machine, accountId);

  stop.abort();
  await finished;
});

it('works again with the agents the server calls alive, but not deleted', async () => {
  const [alive, deleted] = [createAgent(), createAgent()];
  server.connect.mockReturnValue(NEVER);
  chats.deleteAgent.mockResolvedValue(false);
  const { finished, stop } = start();
  await vi.waitFor(() => expect(server.connect).toHaveBeenCalled());

  server.connect.mock.lastCall![1].onAgents({
    agents: [alive, deleted],
    deletedAgentIds: [deleted.id],
    projectFolders: [],
    accountId: crypto.randomUUID(),
  });

  expect(chats.restoreAgents).toHaveBeenCalledExactlyOnceWith([alive.id]);
  stop.abort();
  await finished;
});

it('keeps the new pairing when the old machine is unpaired', async () => {
  const replacement = new Machine({
    ...machine,
    serverUrl: 'https://new.murr.test',
  });
  pairingStore.load
    .mockResolvedValueOnce(machine)
    .mockResolvedValue(replacement);
  server.connect
    .mockReturnValueOnce(throwError(() => new MachineUnpaired()))
    .mockReturnValue(NEVER);

  const { finished, stop } = start();
  await vi.waitFor(() => expect(server.connect).toHaveBeenCalledTimes(2));
  stop.abort();
  await finished;

  expect(chats.deleteAll).not.toHaveBeenCalled();
  expect(pairingStore.delete).not.toHaveBeenCalled();
});

it('tells what an update of Murr would interrupt', async () => {
  server.connect.mockReturnValue(NEVER);
  const { finished, stop } = start();
  await vi.waitFor(() => expect(updates.start).toHaveBeenCalled());
  const work = updates.start.mock.lastCall![0];
  const now = async () => [
    await firstValueFrom(work.isBusy),
    await firstValueFrom(work.isRunning),
  ];

  expect(await now()).toEqual([false, false]);
  isWorking.next(true);
  expect(await now()).toEqual([true, false]);
  isRunning.next(true);
  expect(await now()).toEqual([true, true]);
  isWorking.next(false);
  isRunning.next(false);
  isUpdating.next(true);
  expect(await now()).toEqual([true, true]);
  isUpdating.next(false);

  stop.abort();
  await finished;
});

it('starts no new work once Murr is being updated', async () => {
  server.connect.mockReturnValue(NEVER);
  const { finished, stop } = start();
  await vi.waitFor(() => expect(pause).toHaveBeenLastCalledWith(false));

  updates.status.next(MachineUpdateStatus.Updating);
  expect(pause).toHaveBeenLastCalledWith(true);
  updates.status.next(MachineUpdateStatus.Failed);
  expect(pause).toHaveBeenLastCalledWith(false);

  updates.status.next(null);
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

describe('when the pairing changes under a running daemon', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  const replaceWith = async (replacement: Machine) => {
    server.connect.mockReturnValue(NEVER);
    const { finished, stop } = start();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(server.connect).toHaveBeenCalledOnce();

    pairingStore.load.mockResolvedValue(replacement);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(server.connect).toHaveBeenCalledTimes(2);
    expect(server.connect.mock.lastCall![0]).toBe(replacement);
    stop.abort();
    await finished;
  };

  it('switches to the machine that replaced a forgotten one', async () => {
    const replacement = createMachine();

    await replaceWith(replacement);

    // Там могут лежать уже чаты новой привязки, восстановленные из копии.
    expect(chats.deleteAll).not.toHaveBeenCalled();
    expect(chats.reopen).toHaveBeenCalledExactlyOnceWith(replacement.id, lock);
    expect(agents.open).toHaveBeenLastCalledWith(replacement.id);
    expect(mcpServers.open).toHaveBeenLastCalledWith(replacement.id);
  });

  it('follows the server to a new address without touching the chats', async () => {
    await replaceWith(
      new Machine({ ...machine, serverUrl: 'https://new.murr.test' }),
    );

    expect(chats.deleteAll).not.toHaveBeenCalled();
    expect(chats.reopen).not.toHaveBeenCalled();
  });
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
