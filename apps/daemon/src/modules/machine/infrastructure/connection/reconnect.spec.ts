import { defer, Subject } from 'rxjs';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { ConnectionLost } from './connection-lost.exception.js';
import { reconnect, reconnectDelayMs } from './reconnect.js';

const connect = () => {
  const attempts: Subject<void>[] = [];
  const onDelay = vi.fn<(delayMs: number) => void>();
  const onError = vi.fn<(error: unknown) => void>();
  const subscription = defer(() => {
    const attempt = new Subject<void>();
    attempts.push(attempt);
    return attempt;
  })
    .pipe(reconnect(onDelay))
    .subscribe({ error: onError });

  const loseConnection = () => attempts.at(-1)?.error(new ConnectionLost());
  return { attempts, loseConnection, onDelay, onError, subscription };
};

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => vi.useRealTimers());

it.each([
  [1, 500, 1000],
  [2, 1000, 2000],
  [3, 2000, 4000],
  [1000, 30_000, 60_000],
])('waits before attempt %i from %i to %i ms', (attempt, min, max) => {
  const delayMs = reconnectDelayMs(attempt);

  expect(delayMs).toBeGreaterThanOrEqual(min);
  expect(delayMs).toBeLessThanOrEqual(max);
});

it('starts the pauses over after being online', () => {
  const { attempts, loseConnection, onDelay } = connect();
  for (let failure = 0; failure < 8; failure++) {
    loseConnection();
    vi.advanceTimersByTime(60_000);
  }
  expect(attempts).toHaveLength(9);
  expect(onDelay.mock.lastCall?.[0]).toBeGreaterThanOrEqual(30_000);

  attempts.at(-1)?.next();
  loseConnection();

  expect(onDelay.mock.lastCall?.[0]).toBeLessThanOrEqual(1000);
});

it('does not retry other errors', () => {
  const { attempts, onError } = connect();
  const error = new Error('bug');
  attempts[0]?.error(error);
  vi.advanceTimersByTime(60_000);

  expect(onError).toHaveBeenCalledExactlyOnceWith(error);
  expect(attempts).toHaveLength(1);
});

it('stops even during a pause', () => {
  const { attempts, loseConnection, subscription } = connect();
  loseConnection();
  subscription.unsubscribe();
  vi.advanceTimersByTime(60_000);

  expect(attempts).toHaveLength(1);
});
