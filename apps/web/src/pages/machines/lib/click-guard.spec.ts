import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { createClickGuard } from './click-guard';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it('ignores clicks for a second after the button has changed', () => {
  const guard = createClickGuard();
  expect(guard.accepts()).toBe(true);

  guard.hold();
  vi.advanceTimersByTime(400);
  expect(guard.accepts()).toBe(false);

  vi.advanceTimersByTime(600);
  expect(guard.accepts()).toBe(true);
});
