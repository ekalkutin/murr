import { createPublicKey, verify, type KeyObject } from 'node:crypto';

import {
  machineAuthenticationText,
  machineRestorationText,
} from '@murr/contracts/server/machines';

import { MachineKeyInvalid } from '../exceptions/index.js';

import type { MachineId } from './machine-id.vo.js';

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

  /** Проверяет, что строку `nonce` этим ключом подписала машина `machineId`. */
  public hasAuthenticated(
    machineId: MachineId,
    nonce: string,
    signature: string,
  ): boolean {
    return this.verify(
      machineAuthenticationText(machineId.value, nonce),
      signature,
    );
  }

  /** То же для запроса вернуть машину, которую сервер забыл. */
  public hasAskedToRestore(
    machineId: MachineId,
    code: string,
    accountId: string | null,
    signature: string,
  ): boolean {
    return this.verify(
      machineRestorationText(machineId.value, code, accountId),
      signature,
    );
  }

  private verify(text: string, signature: string): boolean {
    return verify(
      null,
      Buffer.from(text),
      this.key,
      Buffer.from(signature, 'base64'),
    );
  }
}
