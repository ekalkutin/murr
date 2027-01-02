import { Logger } from '@nestjs/common';
import { beforeEach, expect, it, vi } from 'vitest';

import { createDevice } from '@murr/link/testing';

import { AllowedDevices } from './allowed-devices.js';
import type { DevicesStore, RememberedDevices } from './ports/index.js';

const store = {
  load: vi.fn<DevicesStore['load']>(),
  save: vi.fn<DevicesStore['save']>(),
  forgetKeys: vi.fn<DevicesStore['forgetKeys']>(),
  delete: vi.fn<DevicesStore['delete']>(),
};
const machineId = crypto.randomUUID();
let devices: AllowedDevices;

beforeEach(() => {
  Logger.overrideLogger(false);
  vi.resetAllMocks();
  store.load.mockReturnValue(null);
  devices = new AllowedDevices(store);
});

const remembered = (
  publicKeys: readonly string[],
  revokedDeviceIds: readonly string[] = [],
): RememberedDevices => ({ machineId, publicKeys, revokedDeviceIds });

it('remembers the devices for the time without the server', async () => {
  const phone = await createDevice();
  await devices.open(machineId);
  await devices.update(machineId, {
    publicKeys: [phone.publicKey],
    revokedDeviceIds: [],
  });
  expect(devices.keyOf(phone.id)).toBe(phone.publicKey);
  expect(store.save).toHaveBeenCalledWith(remembered([phone.publicKey]));

  store.load.mockReturnValue(remembered([phone.publicKey]));
  const restarted = new AllowedDevices(store);
  await restarted.open(machineId);
  expect(restarted.keyOf(phone.id)).toBe(phone.publicKey);
});

it('does not take back a device that has ever been revoked', async () => {
  const phone = await createDevice();
  store.load.mockReturnValue(remembered([phone.publicKey]));
  await devices.open(machineId);
  await devices.update(machineId, {
    publicKeys: [],
    revokedDeviceIds: [phone.id],
  });
  await devices.update(machineId, {
    publicKeys: [phone.publicKey],
    revokedDeviceIds: [],
  });

  expect(devices.keyOf(phone.id)).toBeNull();
  expect(devices.isRevoked(phone.id)).toBe(true);
  expect(store.save).toHaveBeenLastCalledWith(remembered([], [phone.id]));
});

it('drops a device that the server no longer names', async () => {
  const phone = await createDevice();
  store.load.mockReturnValue(remembered([phone.publicKey]));
  await devices.open(machineId);
  const onChange = vi.fn<() => void>();
  devices.changes.subscribe(onChange);
  await devices.update(machineId, { publicKeys: [], revokedDeviceIds: [] });

  expect(devices.keyOf(phone.id)).toBeNull();
  expect(onChange).toHaveBeenCalledOnce();
});

it('does not mix up devices of two machines', async () => {
  const phone = await createDevice();
  await devices.open(machineId);
  const late = devices.update(machineId, {
    publicKeys: [phone.publicKey],
    revokedDeviceIds: [],
  });
  const replaced = devices.open(crypto.randomUUID());
  const tooLate = devices.update(machineId, {
    publicKeys: [phone.publicKey],
    revokedDeviceIds: [],
  });
  await Promise.all([late, replaced, tooLate]);

  expect(devices.keyOf(phone.id)).toBeNull();
});

it('tells about a revoked device even when the disk is read-only', async () => {
  const phone = await createDevice();
  store.load.mockReturnValue(remembered([phone.publicKey]));
  await devices.open(machineId);
  const failure = () => {
    throw new Error('EROFS');
  };
  store.save.mockImplementation(failure);
  store.forgetKeys.mockImplementation(failure);
  const onChange = vi.fn<() => void>();
  devices.changes.subscribe(onChange);

  const updating = devices.update(machineId, {
    publicKeys: [],
    revokedDeviceIds: [phone.id],
  });
  await expect(updating).rejects.toThrow('EROFS');
  expect(onChange).toHaveBeenCalledOnce();
});

it('does not leave a revoked device on the disk when it cannot save', async () => {
  const phone = await createDevice();
  store.load.mockReturnValue(remembered([phone.publicKey]));
  store.save.mockImplementation(() => {
    throw new Error('ENOSPC');
  });
  await devices.open(machineId);
  await devices.update(machineId, {
    publicKeys: [],
    revokedDeviceIds: [phone.id],
  });

  expect(devices.keyOf(phone.id)).toBeNull();
  expect(store.forgetKeys).toHaveBeenCalled();
  // Иначе вместе с ключами забылись бы отозванные.
  expect(store.delete).not.toHaveBeenCalled();
});

it('forgets everything with the machine', async () => {
  const phone = await createDevice();
  store.load.mockReturnValue(remembered([phone.publicKey]));
  await devices.open(machineId);
  await devices.forget();

  expect(devices.keyOf(phone.id)).toBeNull();
  expect(store.delete).toHaveBeenCalledOnce();
});
