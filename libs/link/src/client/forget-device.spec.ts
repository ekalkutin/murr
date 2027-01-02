import { expect, it, vi } from 'vitest';

import { createDevice } from '../testing/index.ts';

import type { DeviceStore } from './device-store.ts';
import { forgetDevice } from './forget-device.ts';

const setUp = async () => {
  const device = await createDevice();
  const done: string[] = [];
  return {
    done,
    server: {
      revokeDevice: vi.fn<(id: string) => Promise<void>>(async (id) => {
        done.push(`revoke ${id}`);
      }),
    },
    store: {
      find: vi.fn<DeviceStore['find']>(async () => device),
      discard: vi.fn<DeviceStore['discard']>(async (account, id) => {
        done.push(`discard ${account} ${id}`);
      }),
    },
    device,
  };
};

it('revokes the device and then erases its key', async () => {
  const { server, store, device, done } = await setUp();
  await forgetDevice(server, store, 'ann');
  expect(done).toEqual([`revoke ${device.id}`, `discard ann ${device.id}`]);
});

it('erases the key even if the server does not answer', async () => {
  const { server, store, device } = await setUp();
  server.revokeDevice.mockRejectedValue(new TypeError('Failed to fetch'));
  await forgetDevice(server, store, 'ann');
  expect(store.discard).toHaveBeenCalledWith('ann', device.id);
});

it('has nothing to do without a device or a storage', async () => {
  const { server, store } = await setUp();
  store.find.mockResolvedValueOnce(null);
  await forgetDevice(server, store, 'ann');
  store.find.mockRejectedValueOnce(new Error('IndexedDB is off'));
  await forgetDevice(server, store, 'ann');
  expect(server.revokeDevice).not.toHaveBeenCalled();
});
