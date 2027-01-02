import { createHash, createPublicKey } from 'node:crypto';

import { DeviceKeyInvalid } from '../exceptions/index.js';

const CURVE = 'prime256v1';

/** Приводит ключ к одной записи: иначе у одного ключа было бы много номеров. */
const normalize = (value: string): Buffer => {
  try {
    const key = createPublicKey({
      key: Buffer.from(value, 'base64'),
      format: 'der',
      type: 'spki',
    });
    if (key.asymmetricKeyDetails?.namedCurve !== CURVE)
      throw new DeviceKeyInvalid();
    return key.export({ format: 'der', type: 'spki' });
  } catch {
    throw new DeviceKeyInvalid();
  }
};

export class DevicePublicKey {
  /** SPKI DER в Base64. */
  readonly value: string;
  /** Хеш ключа, он же номер устройства. Занять чужой нельзя. */
  readonly deviceId: string;

  constructor(value: string) {
    const der = normalize(value);
    this.value = der.toString('base64');
    this.deviceId = createHash('sha256').update(der).digest('base64url');
  }
}
