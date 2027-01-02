import { expect, it } from 'vitest';

import { textColorOn } from './agent-color';

it('picks readable text for light and dark colors', () => {
  expect(textColorOn('#ffd60a')).toBe('#141414');
  expect(textColorOn('#1f3fae')).toBe('#fff');
});
