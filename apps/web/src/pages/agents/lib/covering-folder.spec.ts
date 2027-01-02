import { expect, it } from 'vitest';

import { coveringFolder } from './covering-folder';

it.each([
  ['/home/ann/shop', '/home/ann/shop'],
  ['/home/ann/shop/', '/home/ann/shop'],
  ['/home/ann/shop/api', '/home/ann/shop'],
  ['/home/ann/shop-old', undefined],
  ['/home/ann', undefined],
  ['/home/ann/shop/../notes', undefined],
  ['C:\\Work\\api', 'C:\\Work'],
])('finds what covers %s', (path, covering) => {
  expect(coveringFolder(['/home/ann/shop', 'C:\\Work'], path)).toBe(covering);
});

it('takes the root of a disk for all its folders', () => {
  expect(coveringFolder(['/'], '/srv')).toBe('/');
});
