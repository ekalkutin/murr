import { Logger } from '@nestjs/common';
import { BehaviorSubject, type Subscription } from 'rxjs';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { MachineUpdateStatus } from '@murr/contracts/server/machines';

import { ReleaseUnavailable, UpdateFailed } from '../exceptions/index.js';
import type { BackgroundUpdate, ReleaseSource } from '../ports/index.js';

import { KeepMurrUpdatedUseCase } from './keep-murr-updated.use-case.js';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

const latest = vi.fn<ReleaseSource['latest']>();
const run = vi.fn<BackgroundUpdate['run']>();
let isBusy: BehaviorSubject<boolean>;
let isRunning: BehaviorSubject<boolean>;
let subscription: Subscription | undefined;

const start = async ({ isSupported = true, version = '1.0.0' } = {}) => {
  const updates = new KeepMurrUpdatedUseCase({ latest }, { isSupported, run });
  subscription = updates.start({ isBusy, isRunning }, version);
  await vi.advanceTimersByTimeAsync(0);

  return updates;
};

beforeEach(() => {
  Logger.overrideLogger(false);
  vi.useFakeTimers();
  vi.resetAllMocks();
  isBusy = new BehaviorSubject(false);
  isRunning = new BehaviorSubject(false);
  latest.mockResolvedValue({ version: '1.1.0', installer: '' });
  run.mockReturnValue(new Promise(() => {}));
});

afterEach(() => {
  subscription?.unsubscribe();
  vi.useRealTimers();
});

it('updates right after the start', async () => {
  const updates = await start();

  expect(run).toHaveBeenCalledOnce();
  expect(updates.status.value).toBe(MachineUpdateStatus.Updating);
});

it('waits until the daemon is not busy', async () => {
  isBusy.next(true);
  const updates = await start();
  await vi.advanceTimersByTimeAsync(HOUR_MS);

  expect(run).not.toHaveBeenCalled();
  expect(updates.status.value).toBeNull();

  isBusy.next(false);
  await vi.advanceTimersByTimeAsync(0);
  expect(run).toHaveBeenCalledOnce();
});

it('does not wait forever for an agent nobody can answer', async () => {
  isBusy.next(true);
  await start();

  await vi.advanceTimersByTimeAsync(4 * HOUR_MS - 1);
  expect(run).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(run).toHaveBeenCalledOnce();
});

it('never cuts a run, however long it takes', async () => {
  isBusy.next(true);
  isRunning.next(true);
  await start();

  await vi.advanceTimersByTimeAsync(24 * HOUR_MS);
  expect(run).not.toHaveBeenCalled();

  // Остался только вопрос без ответа или работа в фоне.
  isRunning.next(false);
  await vi.advanceTimersByTimeAsync(0);
  expect(run).toHaveBeenCalledOnce();
});

it('finds a version released later', async () => {
  latest.mockResolvedValueOnce({ version: '1.0.0', installer: '' });
  await start();
  expect(run).not.toHaveBeenCalled();

  await vi.advanceTimersByTimeAsync(6 * HOUR_MS);

  expect(run).toHaveBeenCalledOnce();
});

it('checks again at once when asked', async () => {
  latest.mockResolvedValueOnce({ version: '1.0.0', installer: '' });
  const updates = await start();

  updates.checkNow();
  await vi.advanceTimersByTimeAsync(0);

  expect(run).toHaveBeenCalledOnce();
});

it('does not repeat a failed update for an hour', async () => {
  run.mockRejectedValue(new UpdateFailed());
  const updates = await start();
  expect(updates.status.value).toBe(MachineUpdateStatus.Failed);

  updates.checkNow();
  await vi.advanceTimersByTimeAsync(HOUR_MS - 1);
  expect(run).toHaveBeenCalledOnce();

  await vi.advanceTimersByTimeAsync(1);
  updates.checkNow();
  await vi.advanceTimersByTimeAsync(0);
  expect(run).toHaveBeenCalledTimes(2);
});

it('waits for the network', async () => {
  latest.mockRejectedValueOnce(new ReleaseUnavailable());
  const updates = await start();
  expect(updates.status.value).toBeNull();

  await vi.advanceTimersByTimeAsync(MINUTE_MS);

  expect(run).toHaveBeenCalledOnce();
});

it('only tells about a new version without the service', async () => {
  const updates = await start({ isSupported: false });

  expect(latest).toHaveBeenCalledOnce();
  expect(run).not.toHaveBeenCalled();
  expect(updates.status.value).toBeNull();
});

it('leaves a build from source alone', async () => {
  await start({ version: 'dev' });

  expect(latest).not.toHaveBeenCalled();
});

it('leaves nothing running once stopped', async () => {
  latest.mockRejectedValueOnce(new ReleaseUnavailable());
  await start();

  subscription?.unsubscribe();

  expect(vi.getTimerCount()).toBe(0);
});

it('cancels a request in progress', async () => {
  latest.mockReturnValue(new Promise(() => {}));
  await start();

  subscription?.unsubscribe();

  expect(latest.mock.lastCall?.[0]?.aborted).toBe(true);
});
