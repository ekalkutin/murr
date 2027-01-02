import {
  appendFileSync,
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
const revokedPath = () => join(directory, 'revoked-devices');

it('keeps the devices in a file only the owner can read', () => {
  store.save(devices);

  expect(store.load(devices.machineId)).toEqual(devices);
  expect(statSync(path()).mode & 0o777).toBe(0o600);
  expect(statSync(revokedPath()).mode & 0o777).toBe(0o600);
  expect(readdirSync(directory)).toEqual(['devices.json', 'revoked-devices']);
});

it('deletes devices of another machine', () => {
  store.save(devices);
  expect(store.load(crypto.randomUUID())).toBeNull();
  expect(readdirSync(directory)).toEqual([]);
});

it.each(['', '{', '{"version":2}', 'null'])(
  'takes the damaged file %j for an empty one, but remembers the revoked',
  (content) => {
    writeFileSync(path(), content);
    expect(store.load(devices.machineId)).toBeNull();

    store.save(devices);
    writeFileSync(path(), content);
    expect(store.load(devices.machineId)).toEqual({
      machineId: devices.machineId,
      publicKeys: [],
      revokedDeviceIds: devices.revokedDeviceIds,
    });
  },
);

it('remembers the revoked when the list of devices could not be saved', () => {
  store.save(devices);
  store.forgetKeys();
  expect(existsSync(path())).toBe(false);
  expect(store.load(devices.machineId)).toMatchObject({
    publicKeys: [],
    revokedDeviceIds: devices.revokedDeviceIds,
  });
});

it('loses only the line that was not written to the end', () => {
  store.save(devices);
  appendFileSync(revokedPath(), `${devices.machineId} ttt`);
  const next = 'n'.repeat(43);
  store.save({ ...devices, revokedDeviceIds: [next] });

  expect(store.load(devices.machineId)?.revokedDeviceIds).toEqual([
    ...devices.revokedDeviceIds,
    next,
  ]);
});

it('writes a revoked device once', () => {
  store.save(devices);
  const { size } = statSync(revokedPath());
  store.save(devices);
  expect(statSync(revokedPath()).size).toBe(size);
});

it('forgets everything with the machine', () => {
  store.save(devices);
  store.delete();
  expect(readdirSync(directory)).toEqual([]);
});
