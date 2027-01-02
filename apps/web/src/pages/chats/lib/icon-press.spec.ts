import { expect, it } from 'vitest';

import { IconPress, iconPress } from './icon-press';

it('closes any tab with a mouse or a key', () => {
  for (const isOpen of [true, false])
    expect(iconPress({ isTouch: false, isOpen, openForMs: 0 })).toBe(
      IconPress.Close,
    );
});

it('opens a tab with a finger and closes it only with a later tap', () => {
  const touch = { isTouch: true, isOpen: true };
  expect(iconPress({ ...touch, isOpen: false, openForMs: 9000 })).toBe(
    IconPress.Open,
  );
  expect(iconPress({ ...touch, openForMs: 350 })).toBe(IconPress.Ignore);
  expect(iconPress({ ...touch, openForMs: 600 })).toBe(IconPress.Close);
});
