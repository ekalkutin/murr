import { expect, it } from 'vitest';

import { eyeArea, isSettled } from './settled-eyes';

it('sees a closed eye as a small one', () => {
  const open = eyeArea('matrix(0.97,-0.1,0.2,0.95,-20.1,4)');
  const closed = eyeArea('matrix(0.97,-0.006,0.2,0.057,-20.1,4)');
  expect(open).toBeGreaterThan(0.9);
  expect(closed).toBeLessThan(0.1);
});

it('waits for the end of a blink', () => {
  expect(isSettled([1.9, 1.9])).toBe(false);
  expect(isSettled([1.9, 1.5, 0.9])).toBe(false);
  expect(isSettled([0.4, 0.1, 0.5])).toBe(false);
  expect(isSettled([0.1, 1.9, 1.91, 1.9])).toBe(true);
});
