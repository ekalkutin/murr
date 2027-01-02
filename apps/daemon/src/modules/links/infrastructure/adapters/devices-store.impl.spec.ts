import {
  existsSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, expect, it } from 'vitest';

import { DevicesStoreImpl } from './devices-store.impl.js';

let directory: string;
let store: DevicesStoreImpl;
const devices = {
  machineId: crypto.randomUUID(),
  publicKeys: ['AAAA'],
  revokedDeviceIds: ['r'.repeat(43)],
};

beforeEach(() => {
  Logger.overrideLogger(false);
  directory = mkdtempSync(join(tmpdir(), 'murr-devices-'));
  store = new DevicesStoreImpl(directory);
});
afterEach(() => rmSync(directory, { recursive: true }));

const path = () => join(directory, 'devices.json');

it('keeps the devices in a file only the owner can read', () => {
  store.save(devices);

  expect(store.load(devices.machineId)).toEqual(devices);
  expect(statSync(path()).mode & 0o777).toBe(0o600);
  expect(readdirSync(directory)).toEqual(['devices.json']);
});

it('deletes devices of another machine', () => {
  store.save(devices);
  expect(store.load(crypto.randomUUID())).toBeNull();
  expect(existsSync(path())).toBe(false);
});

it.each(['', '{', '{"version":2}', 'null'])(
  'takes the damaged file %j for an empty one',
  (content) => {
    writeFileSync(path(), content);
    expect(store.load(devices.machineId)).toBeNull();
  },
);
