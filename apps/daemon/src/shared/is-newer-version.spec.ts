import { expect, it } from 'vitest';

import { isNewerVersion } from './is-newer-version.js';

it.each([
  ['1.10.0', '1.9.0', true],
  ['2.0.0', '1.99.99', true],
  ['1.2.3', '1.2.3', false],
  ['1.2.0', '1.10.0', false],
])('%s is newer than %s: %s', (version, current, expected) => {
  expect(isNewerVersion(version, current)).toBe(expected);
});
