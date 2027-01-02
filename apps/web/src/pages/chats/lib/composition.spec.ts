import { expect, it } from 'vitest';

import { isComposing } from './composition';

it('tells Enter of an input method from a usual one', () => {
  expect(isComposing({ isComposing: false, keyCode: 13 })).toBe(false);
  expect(isComposing({ isComposing: true, keyCode: 13 })).toBe(true);
  expect(isComposing({ isComposing: false, keyCode: 229 })).toBe(true);
});
