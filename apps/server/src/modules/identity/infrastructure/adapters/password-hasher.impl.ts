import { argon2, randomBytes, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

import { Injectable } from '@nestjs/common';

import { PasswordHasher } from '../../application/ports/index.js';

const argon2Async = promisify(argon2);

@Injectable()
export class PasswordHasherImpl extends PasswordHasher {
  public override async hash(password: string): Promise<string> {
    const salt = randomBytes(16);
    const key = await this.deriveKey(password, salt);

    return `${salt.toString('hex')}:${key.toString('hex')}`;
  }

  public override async verify(
    password: string,
    hash: string,
  ): Promise<boolean> {
    const [salt = '', key = ''] = hash.split(':');
    const actualKey = await this.deriveKey(password, Buffer.from(salt, 'hex'));

    return timingSafeEqual(actualKey, Buffer.from(key, 'hex'));
  }

  /** Параметры — минимум OWASP для Argon2id, `memory` в КиБ. */
  private deriveKey(password: string, salt: Buffer): Promise<Buffer> {
    return argon2Async('argon2id', {
      message: password,
      nonce: salt,
      memory: 19_456,
      passes: 2,
      parallelism: 1,
      tagLength: 32,
    });
  }
}
