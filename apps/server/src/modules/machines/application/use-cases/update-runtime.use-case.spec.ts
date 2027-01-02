import { beforeEach, expect, it, vi } from 'vitest';

import {
  RuntimeKind,
  RuntimeStatus,
  RuntimeUpdateStatus,
} from '@murr/contracts/server/machines';

import { AccountId, UnitOfWork } from '../../../../shared/kernel/index.js';
import { Runtime, type Machine } from '../../domain/entities/index.js';
import { MachineId } from '../../domain/value-objects/index.js';
import { MachineOffline } from '../exceptions/index.js';
import type {
  MachineConnection,
  MachineConnections,
  MachineRepository,
  RuntimeRepository,
} from '../ports/index.js';

import { UpdateRuntimeUseCase } from './update-runtime.use-case.js';

const accountId = new AccountId(crypto.randomUUID());
const machineId = new MachineId(crypto.randomUUID());
const outdated = Runtime.create({
  machineId,
  kind: RuntimeKind.Codex,
  status: RuntimeStatus.Outdated,
  version: '0.99.0',
  availableVersion: '0.180.0',
  updateStatus: null,
});

const connectionStub = () => ({
  isOpen: () => true,
  updateRuntime: vi.fn<MachineConnection['updateRuntime']>(),
  sendAgents: () => {},
  settleAgents: () => {},
  sendDevices: () => {},
  openLink: () => {},
  close: () => {},
  cancelRuntimeUpdate: () => {},
});

let stored: Runtime;
let connection: MachineConnection | null;
/** Что успевает случиться, пока транзакция ждёт своей очереди. */
let beforeTransaction: () => void;
let updateRuntime: UpdateRuntimeUseCase;

beforeEach(() => {
  stored = outdated;
  beforeTransaction = () => {};
  const runtimes: RuntimeRepository = {
    lockByMachine: async () => beforeTransaction(),
    findById: async () => stored,
    findByMachines: async () => [stored],
    save: async (runtime) => {
      stored = runtime;
    },
  };
  const machine = {
    id: machineId,
    isOwnedBy: () => true,
  } as unknown as Machine;
  const unitOfWork: UnitOfWork = { run: (work) => work() };

  updateRuntime = new UpdateRuntimeUseCase(
    runtimes,
    { findById: async () => machine } as unknown as MachineRepository,
    { find: () => connection } as unknown as MachineConnections,
    unitOfWork,
  );
});

it('keeps what the machine reported in the meantime', async () => {
  connection = connectionStub();
  beforeTransaction = () => {
    stored = outdated.update({
      status: RuntimeStatus.Ready,
      version: '0.180.0',
      availableVersion: null,
      updateStatus: null,
    });
  };

  await updateRuntime.execute(accountId, outdated.id);

  expect(stored).toMatchObject({
    status: RuntimeStatus.Ready,
    version: '0.180.0',
    availableVersion: null,
    updateStatus: RuntimeUpdateStatus.Updating,
  });
});

it('sends the command to the connection that replaced the previous one', async () => {
  const previous = connectionStub();
  const current = connectionStub();
  connection = previous;
  beforeTransaction = () => {
    connection = current;
  };

  await updateRuntime.execute(accountId, outdated.id);

  expect(previous.updateRuntime).not.toHaveBeenCalled();
  expect(current.updateRuntime).toHaveBeenCalledExactlyOnceWith(
    RuntimeKind.Codex,
  );
});

it('does not start an update of a machine that is offline', async () => {
  connection = null;

  await expect(
    updateRuntime.execute(accountId, outdated.id),
  ).rejects.toBeInstanceOf(MachineOffline);
  expect(stored).toBe(outdated);
});

it('repeats the command without hiding that the update is waiting', async () => {
  const current = connectionStub();
  connection = current;
  stored = outdated.update({
    ...outdated,
    updateStatus: RuntimeUpdateStatus.Waiting,
  });

  await updateRuntime.execute(accountId, outdated.id);

  expect(stored.updateStatus).toBe(RuntimeUpdateStatus.Waiting);
  expect(current.updateRuntime).toHaveBeenCalledOnce();
});

it('updates a runtime that is signed out', async () => {
  const current = connectionStub();
  connection = current;
  stored = outdated.update({
    status: RuntimeStatus.SignedOut,
    version: '0.179.0',
    availableVersion: '0.180.0',
    updateStatus: null,
  });

  await updateRuntime.execute(accountId, outdated.id);

  expect(stored.updateStatus).toBe(RuntimeUpdateStatus.Updating);
  expect(current.updateRuntime).toHaveBeenCalledOnce();
});
