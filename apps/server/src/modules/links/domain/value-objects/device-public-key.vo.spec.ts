import { generateKeyPairSync } from 'node:crypto';

import { expect, it } from 'vitest';

import { deviceIdSchema } from '@murr/contracts/daemon/links';

import { DeviceKeyInvalid } from '../exceptions/index.js';

import { DevicePublicKey } from './device-public-key.vo.js';

const exportKey = (type: 'ed25519' | 'P-256' | 'P-384') => {
  const { publicKey } =
    type === 'ed25519'
      ? generateKeyPairSync(type)
      : generateKeyPairSync('ec', { namedCurve: type });
  return publicKey.export({ format: 'der', type: 'spki' }).toString('base64');
};

it('names a device by its key', () => {
  const key = exportKey('P-256');

  const { deviceId } = new DevicePublicKey(key);

  expect(deviceIdSchema.parse(deviceId)).toBe(
    new DevicePublicKey(key).deviceId,
  );
  expect(new DevicePublicKey(exportKey('P-256')).deviceId).not.toBe(deviceId);
});

it.each([
  ['another curve', exportKey('P-384')],
  ['another kind of key', exportKey('ed25519')],
  ['garbage', 'bm90IGEga2V5'],
])('rejects %s', (_, key) => {
  expect(() => new DevicePublicKey(key)).toThrow(DeviceKeyInvalid);
});
