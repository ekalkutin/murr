import { posix, win32 } from 'node:path';

import { expect, it } from 'vitest';

import { containsPath } from './contains-path.js';

it.each([
  ['/p', '/p', true],
  ['/p', '/p/', true],
  ['/p/', '/p/sub/../other', true],
  ['/p', '/p/..sub', true],
  ['/p/sub', '/p', false],
  ['/p', '/p2', false],
  ['/p', '/q', false],
])('%s contains %s: %s', (folder, path, expected) => {
  expect(containsPath(folder, path, posix)).toBe(expected);
});

it.each([
  ['C:\\Work', 'c:/work/app/', true],
  ['C:\\Work\\', 'C:\\Work', true],
  ['C:\\Work', 'C:\\Work2', false],
  ['C:\\Work', 'D:\\Work', false],
])('on Windows %s contains %s: %s', (folder, path, expected) => {
  expect(containsPath(folder, path, win32)).toBe(expected);
});
