import { expect, it } from 'vitest';

import { splitPath } from './split-path';

it.each([
  ['/home/ann/shop', 'shop', '/home/ann'],
  ['/home/ann/shop/', 'shop', '/home/ann'],
  ['C:\\Work\\shop', 'shop', 'C:\\Work'],
  ['/srv', 'srv', '/'],
  ['C:\\Work', 'Work', 'C:\\'],
  ['/', '/', ''],
  ['C:\\', 'C:\\', ''],
  ['shop', 'shop', ''],
])('splits %s', (path, name, parent) => {
  expect(splitPath(path)).toEqual({ name, parent });
});
