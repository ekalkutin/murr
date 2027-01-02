import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, expect, it } from 'vitest';

import { CrashesStoreImpl } from './crashes-store.impl.js';

let directory: string;
beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), 'murr-crashes-'));
});
afterEach(() => rmSync(directory, { recursive: true }));

const store = (bootId: string | null = 'boot') =>
  new CrashesStoreImpl(directory, () => bootId);
const crashes = { hasOpenLink: true, crashedAt: [1, 2] };

it('remembers crashes for the next daemon', () => {
  expect(store().load()).toBeNull();
  store().save(crashes);
  expect(store().load()).toEqual(crashes);
  expect(readdirSync(directory)).toEqual(['link-crashes.json']);
});

it('does not take a power cut for a crash', () => {
  store().save(crashes);
  expect(store('next boot').load()).toEqual({
    hasOpenLink: false,
    crashedAt: [1, 2],
  });
});

it.each(['', '{', 'null', '{"crashedAt":"x"}'])(
  'starts anew from the damaged file %j',
  (content) => {
    writeFileSync(join(directory, 'link-crashes.json'), content);
    expect(store().load()).toBeNull();
  },
);
