import { homedir } from 'node:os';
import { join } from 'node:path';

import { afterEach, expect, it, vi } from 'vitest';

import { murrHome } from './murr-home.js';

afterEach(() => vi.unstubAllEnvs());

it('makes a relative path absolute', () => {
  vi.stubEnv('MURR_HOME', './murr-dev');

  expect(murrHome()).toBe(join(process.cwd(), 'murr-dev'));
});

it('uses the home directory by default', () => {
  vi.stubEnv('MURR_HOME', '');

  expect(murrHome()).toBe(join(homedir(), '.murr'));
});
