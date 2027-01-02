import { COLOR_BY_ID } from 'bloub-react';
import { expect, it } from 'vitest';

import { textColorOn, textColorOnPale } from './agent-color';

it('picks readable text for light and dark colors', () => {
  expect(textColorOn('#ffd60a')).toBe('#141414');
  expect(textColorOn('#1f3fae')).toBe('#fff');
});

it('keeps the text of an unsent message readable for every avatar', () => {
  for (const { hex } of COLOR_BY_ID.values())
    for (const theme of ['light', 'dark'] as const)
      expect(textColorOnPale(hex, theme).contrast).toBeGreaterThanOrEqual(4.5);
});
