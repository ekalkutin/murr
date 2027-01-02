import { once } from 'node:events';

import { Logger } from '@nestjs/common';
import { beforeEach, expect, it, vi } from 'vitest';

import {
  RuntimeKind,
  RuntimeStatus,
  RuntimeUpdateStatus,
  type ReportedRuntimeDto,
} from '@murr/contracts/server/machines';

import {
  RuntimeStates,
  type DetectedRuntime,
} from '../../domain/entities/index.js';
import type {
  RuntimeDetector,
  RuntimeLock,
  RuntimeLocks,
  RuntimeUpdater,
} from '../ports/index.js';
import { RuntimeSessions } from '../sessions/index.js';

import { UpdateRuntimeUseCase } from './update-runtime.use-case.js';
import { WatchRuntimesUseCase } from './watch-runtimes.use-case.js';

const kind = RuntimeKind.Codex;
const outdated: DetectedRuntime = {
  kind,
  status: RuntimeStatus.Outdated,
  version: '0.99.0',
  availableVersion: '0.180.0',
};
const updated: DetectedRuntime = {
  kind,
  status: RuntimeStatus.SignedOut,
  version: '0.180.0',
  availableVersion: null,
};

const detect = vi.fn<RuntimeDetector['detect']>();
const update = vi.fn<RuntimeUpdater['update']>();
const lockForUpdate = vi.fn<RuntimeLocks['lockForUpdate']>();
const release = vi.fn<RuntimeLock['release']>();
const closeIdle = vi.spyOn(RuntimeSessions.prototype, 'closeIdle');
let watchRuntimes: WatchRuntimesUseCase;
let updateRuntime: UpdateRuntimeUseCase;
let sessions: RuntimeSessions;
let reports: ReportedRuntimeDto[];

beforeEach(async () => {
  Logger.overrideLogger(false);
  vi.resetAllMocks();
  detect.mockResolvedValue(outdated);
  lockForUpdate.mockReturnValue({ release });
  closeIdle.mockResolvedValue();
  const locks = { lockForWork: () => null, lockForUpdate };
  const states = new RuntimeStates();
  watchRuntimes = new WatchRuntimesUseCase([{ kind, detect }], states);
  sessions = new RuntimeSessions(locks);
  updateRuntime = new UpdateRuntimeUseCase(
    [{ kind, update }],
    watchRuntimes,
    states,
    sessions,
  );
  reports = [];
  watchRuntimes.runtimes.subscribe(([runtime]) => reports.push(runtime!));
  await watchRuntimes.check();
});

it('reports the new version and the end of the update as one change', async () => {
  update.mockImplementation(async () => {
    detect.mockResolvedValue(updated);
  });

  await updateRuntime.execute(kind);

  const { Updating } = RuntimeUpdateStatus;
  expect(reports).toEqual([
    { ...outdated, updateStatus: null },
    { ...outdated, updateStatus: Updating },
    { ...updated, updateStatus: null },
  ]);
});

it('fails when the updater fails or changes nothing', async () => {
  const failed = { ...outdated, updateStatus: RuntimeUpdateStatus.Failed };

  update.mockRejectedValueOnce(new Error('no space left'));
  await updateRuntime.execute(kind);
  expect(reports.at(-1)).toEqual(failed);

  await updateRuntime.execute(kind);
  expect(update).toHaveBeenCalledTimes(2);
  expect(reports.at(-1)).toEqual(failed);
});

it('forgets the failure once the runtime is updated by hand', async () => {
  update.mockRejectedValue(new Error('no space left'));
  await updateRuntime.execute(kind);

  await watchRuntimes.check();
  expect(reports.at(-1)?.updateStatus).toBe(RuntimeUpdateStatus.Failed);

  detect.mockResolvedValue(updated);
  await watchRuntimes.check();
  expect(reports.at(-1)).toEqual({ ...updated, updateStatus: null });
});

it('remembers the failure when a later check fails', async () => {
  update.mockRejectedValue(new Error('no space left'));
  await updateRuntime.execute(kind);

  detect.mockRejectedValueOnce(new Error('timeout'));
  await watchRuntimes.check();
  expect(reports.at(-1)).toMatchObject({
    status: RuntimeStatus.Failed,
    updateStatus: RuntimeUpdateStatus.Failed,
  });

  await watchRuntimes.check();
  expect(reports.at(-1)).toEqual({
    ...outdated,
    updateStatus: RuntimeUpdateStatus.Failed,
  });

  detect.mockResolvedValue(updated);
  await watchRuntimes.check();
  expect(reports.at(-1)).toEqual({ ...updated, updateStatus: null });
});

it('stops offering a version that the update does not bring', async () => {
  const ready = { ...updated, availableVersion: '0.181.0' };
  detect.mockResolvedValue(ready);
  await watchRuntimes.check();
  expect(reports.at(-1)).toMatchObject({ availableVersion: '0.181.0' });

  await updateRuntime.execute(kind);
  expect(reports.at(-1)).toMatchObject({
    availableVersion: null,
    updateStatus: null,
  });

  detect.mockResolvedValue({ ...ready, availableVersion: '0.182.0' });
  await watchRuntimes.check();
  expect(reports.at(-1)).toMatchObject({ availableVersion: '0.182.0' });
});

it('runs one update of a runtime at a time', async () => {
  const { promise, resolve } = Promise.withResolvers<void>();
  update.mockReturnValue(promise);

  const first = updateRuntime.execute(kind);
  await updateRuntime.execute(kind);
  resolve();
  await first;

  expect(update).toHaveBeenCalledOnce();
});

it('does not trust a check that started before the update ended', async () => {
  const { promise, resolve } = Promise.withResolvers<DetectedRuntime>();
  detect.mockReturnValueOnce(promise).mockResolvedValue(updated);
  const earlyCheck = watchRuntimes.check();

  const updating = updateRuntime.execute(kind);
  resolve(outdated);
  await Promise.all([earlyCheck, updating]);

  expect(reports.at(-1)).toEqual({ ...updated, updateStatus: null });
});

it('stops only after the updater has stopped', async () => {
  const ended = Promise.withResolvers<void>();
  update.mockImplementation(async (signal) => {
    await once(signal, 'abort');
    await ended.promise;
    throw signal.reason;
  });
  const updating = updateRuntime.execute(kind);
  await vi.waitFor(() => expect(update).toHaveBeenCalledOnce());
  const onStop = vi.fn<() => void>();

  const stopping = updateRuntime.stop().then(onStop);
  await new Promise(setImmediate);
  expect(onStop).not.toHaveBeenCalled();

  ended.resolve();
  await Promise.all([stopping, updating]);
  await updateRuntime.execute(kind);
  expect(update).toHaveBeenCalledOnce();
});

it('waits for the agent and then starts by itself, once', async () => {
  const signedOut = {
    ...updated,
    version: '0.179.0',
    availableVersion: '0.180.0',
  };
  detect.mockResolvedValue(signedOut);
  await watchRuntimes.check();
  lockForUpdate.mockReturnValue(null);
  update.mockImplementation(async () => {
    expect(closeIdle).toHaveBeenCalledExactlyOnceWith(kind);
    expect(release).not.toHaveBeenCalled();
    detect.mockResolvedValue(updated);
  });

  const updating = updateRuntime.execute(kind);
  await updateRuntime.execute(kind);
  await watchRuntimes.check();
  expect(update).not.toHaveBeenCalled();
  expect(closeIdle).not.toHaveBeenCalled();

  lockForUpdate.mockReturnValue({ release });
  await updating;

  const { Waiting, Updating } = RuntimeUpdateStatus;
  expect(reports.slice(-4)).toEqual([
    { ...signedOut, updateStatus: null },
    { ...signedOut, updateStatus: Waiting },
    { ...signedOut, updateStatus: Updating },
    { ...updated, updateStatus: null },
  ]);
  expect(update).toHaveBeenCalledOnce();
  expect(release).toHaveBeenCalledOnce();
});

it('lets the agents work again after a failure', async () => {
  update.mockRejectedValue(new Error('no space left'));

  await updateRuntime.execute(kind);

  expect(release).toHaveBeenCalledOnce();
});

it('stops without an update while it waits for the agent', async () => {
  lockForUpdate.mockReturnValue(null);
  const updating = updateRuntime.execute(kind);

  await updateRuntime.stop();
  await updating;

  expect(update).not.toHaveBeenCalled();
});

it('forgets an update cancelled before it started and may begin it again', async () => {
  lockForUpdate.mockReturnValue(null);
  const cancelled = updateRuntime.execute(kind);
  updateRuntime.cancel(kind);
  expect(reports.at(-1)).toEqual({ ...outdated, updateStatus: null });

  const again = updateRuntime.execute(kind);
  await cancelled;
  expect(reports.at(-1)?.updateStatus).toBe(RuntimeUpdateStatus.Waiting);
  expect(update).not.toHaveBeenCalled();

  lockForUpdate.mockReturnValue({ release });
  await again;
  expect(update).toHaveBeenCalledOnce();
});

it('finishes an update that has started before it was cancelled', async () => {
  const installed = Promise.withResolvers<void>();
  update.mockReturnValue(installed.promise);
  const updating = updateRuntime.execute(kind);
  await vi.waitFor(() => expect(update).toHaveBeenCalled());

  updateRuntime.cancel(kind);
  expect(reports.at(-1)?.updateStatus).toBe(RuntimeUpdateStatus.Updating);

  detect.mockResolvedValue(updated);
  installed.resolve();
  await updating;
  expect(reports.at(-1)).toEqual({ ...updated, updateStatus: null });
});

it('does not start while Murr itself is being updated', async () => {
  sessions.pause(true);
  const updating = updateRuntime.execute(kind);
  await watchRuntimes.check();
  expect(reports.at(-1)?.updateStatus).toBe(RuntimeUpdateStatus.Waiting);
  expect(lockForUpdate).not.toHaveBeenCalled();

  sessions.pause(false);
  await updating;
  expect(update).toHaveBeenCalledOnce();
});
