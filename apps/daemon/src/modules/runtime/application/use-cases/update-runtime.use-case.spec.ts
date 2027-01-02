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
import type { RuntimeDetector, RuntimeUpdater } from '../ports/index.js';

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
let watchRuntimes: WatchRuntimesUseCase;
let updateRuntime: UpdateRuntimeUseCase;
let reports: ReportedRuntimeDto[];

beforeEach(async () => {
  Logger.overrideLogger(false);
  vi.resetAllMocks();
  detect.mockResolvedValue(outdated);
  const states = new RuntimeStates();
  watchRuntimes = new WatchRuntimesUseCase([{ kind, detect }], states);
  updateRuntime = new UpdateRuntimeUseCase(
    [{ kind, update }],
    watchRuntimes,
    states,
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
  const onStop = vi.fn<() => void>();

  const stopping = updateRuntime.stop().then(onStop);
  await new Promise(setImmediate);
  expect(onStop).not.toHaveBeenCalled();

  ended.resolve();
  await Promise.all([stopping, updating]);
  await updateRuntime.execute(kind);
  expect(update).toHaveBeenCalledOnce();
});
