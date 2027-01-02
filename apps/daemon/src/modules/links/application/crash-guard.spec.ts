import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { CrashGuard } from './crash-guard.js';
import type { LinkCrashes } from './ports/index.js';

const MINUTE_MS = 60_000;
let saved: LinkCrashes | null;
const store = {
  load: vi.fn<() => LinkCrashes | null>(),
  save: vi.fn<(crashes: LinkCrashes) => void>(),
};

beforeEach(() => {
  Logger.overrideLogger(false);
  vi.useFakeTimers();
  saved = null;
  store.load.mockImplementation(() => saved);
  store.save.mockImplementation((crashes) => {
    saved = crashes;
  });
});
afterEach(() => void vi.useRealTimers());

const startDaemon = () => {
  const guard = new CrashGuard(store);
  guard.start();
  return guard;
};
/** Новый процесс находит отметку прежнего, который её не убрал. */
const crash = () => startDaemon().watch();
const pass = (ms: number) => vi.advanceTimersByTime(ms);

it('gives up links after three crashes with an open link', () => {
  crash();
  pass(MINUTE_MS);
  crash();
  pass(MINUTE_MS);
  crash();
  expect(startDaemon().isTripped).toBe(true);
  // Перезапуск паузу не отменяет.
  expect(startDaemon().isTripped).toBe(true);
});

it('puts up with two crashes', () => {
  crash();
  crash();
  expect(startDaemon().isTripped).toBe(false);
});

it('tries again after a while, and the old crashes do not count', () => {
  for (let count = 0; count < 3; count++) crash();
  const guard = startDaemon();
  pass(31 * MINUTE_MS);
  expect(guard.isTripped).toBe(false);

  guard.watch();
  expect(startDaemon().isTripped).toBe(false);
});

it('does not add up rare crashes', () => {
  for (let count = 0; count < 5; count++) {
    crash();
    pass(6 * MINUTE_MS);
  }
  expect(startDaemon().isTripped).toBe(false);
});

it('does not count normal stops', () => {
  for (let count = 0; count < 5; count++) {
    const guard = startDaemon();
    guard.watch();
    guard.stop();
  }
  expect(startDaemon().isTripped).toBe(false);
});

it('does not count a crash that came after the links', () => {
  for (let count = 0; count < 3; count++) {
    const guard = startDaemon();
    guard.watch();
    guard.release();
    pass(5_000);
  }
  expect(startDaemon().isTripped).toBe(false);
});

it('still counts a crash while the last link is being closed', () => {
  for (let count = 0; count < 3; count++) {
    const guard = startDaemon();
    guard.watch();
    guard.release();
    pass(500);
  }
  expect(startDaemon().isTripped).toBe(true);
});

it('keeps the mark when a new link replaces the last one', () => {
  for (let count = 0; count < 3; count++) {
    const guard = startDaemon();
    guard.watch();
    guard.release();
    guard.watch();
    pass(5_000);
  }
  expect(startDaemon().isTripped).toBe(true);
});

it('writes only when something changes', () => {
  const guard = startDaemon();
  store.save.mockClear();
  guard.watch();
  guard.watch();
  guard.stop();
  guard.stop();
  expect(store.save).toHaveBeenCalledTimes(2);
});

it('does not lock links forever when the clock goes back', () => {
  vi.setSystemTime(new Date('2030-01-01'));
  for (let count = 0; count < 3; count++) crash();
  vi.setSystemTime(new Date('2027-01-01'));
  expect(startDaemon().isTripped).toBe(false);
});

it('works without a disk', () => {
  store.save.mockImplementation(() => {
    throw new Error('EROFS');
  });
  const guard = startDaemon();
  expect(() => [guard.watch(), guard.stop()]).not.toThrow();
  expect(guard.isTripped).toBe(false);
});
