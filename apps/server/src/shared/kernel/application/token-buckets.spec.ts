import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { TokenBuckets } from './token-buckets.js';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it('lets in a few at once and then one at a time', () => {
  const buckets = new TokenBuckets({ capacity: 2, refillMs: 1000 });

  expect([1, 2, 3].map(() => buckets.take('a'))).toEqual([0, 0, 1000]);
  expect(buckets.take('b')).toBe(0);
  vi.advanceTimersByTime(400);
  expect(buckets.take('a')).toBe(600);
  vi.advanceTimersByTime(600);
  expect([1, 2].map(() => buckets.take('a'))).toEqual([0, 1000]);
});

it('gives an attempt back, but never more than there were', () => {
  const buckets = new TokenBuckets({ capacity: 1, refillMs: 1000 });
  buckets.take('a');

  buckets.giveBack('a');
  buckets.giveBack('a');

  expect([1, 2].map(() => buckets.take('a'))).toEqual([0, 1000]);
});
