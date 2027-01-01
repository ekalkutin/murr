import { createPublicKey, verify, type KeyObject } from 'node:crypto';

import { MachineKeyInvalid } from '../exceptions/index.js';

const parseKey = (value: string): KeyObject => {
  try {
    return createPublicKey({
      key: Buffer.from(value, 'base64'),
      format: 'der',
      type: 'spki',
    });
  } catch {
    throw new MachineKeyInvalid();
  }
};

export class MachinePublicKey {
  private readonly key: KeyObject;

  /** `value` — ключ SPKI DER в Base64. */
  constructor(readonly value: string) {
    this.key = parseKey(value);
    if (this.key.asymmetricKeyType !== 'ed25519') throw new MachineKeyInvalid();
  }

  public verify(text: string, signature: string): boolean {
    return verify(
      null,
      Buffer.from(text),
      this.key,
      Buffer.from(signature, 'base64'),
    );
  }
}
