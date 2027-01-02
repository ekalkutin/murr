import { Injectable } from '@nestjs/common';

import { TokenBuckets } from '../../../../shared/kernel/index.js';
import type { Email } from '../../domain/value-objects/index.js';
import { TooManyAttempts } from '../exceptions/index.js';

import { networkOf } from './client-network.js';

type Attempt = Readonly<{
  email: Email;
  address: string;
  /** В этом браузере в аккаунт уже входили. */
  isKnownBrowser: boolean;
}>;

const MINUTE_MS = 60_000;

/**
 * Не даёт подбирать пароль. Пределы чужих попыток не мешают владельцу: знакомый
 * браузер считаем отдельно, а новому адресу остаётся хотя бы одна попытка в час.
 */
@Injectable()
export class SignInLimits {
  private readonly knownBrowsers = new TokenBuckets({
    capacity: 10,
    refillMs: MINUTE_MS,
  });
  private readonly addresses = new TokenBuckets({
    capacity: 20,
    refillMs: MINUTE_MS,
  });
  private readonly accounts = new TokenBuckets({
    capacity: 50,
    refillMs: 2 * MINUTE_MS,
  });
  private readonly lastChances = new TokenBuckets({
    capacity: 1,
    refillMs: 60 * MINUTE_MS,
  });

  /** Засчитывает попытку до проверки пароля и возвращает, как её отменить. */
  public take(attempt: Attempt): () => void {
    const { email, address, isKnownBrowser } = attempt;
    if (isKnownBrowser) return this.takeFrom(this.knownBrowsers, email.value);

    const cancelAddress = this.takeFrom(this.addresses, networkOf(address, 4));
    if (this.accounts.take(email.value) === 0)
      return () => {
        cancelAddress();
        this.accounts.giveBack(email.value);
      };

    try {
      const network = networkOf(address, 3);
      const cancel = this.takeFrom(
        this.lastChances,
        `${email.value} ${network}`,
      );
      return () => {
        cancelAddress();
        cancel();
      };
    } catch (error) {
      cancelAddress();
      throw error;
    }
  }

  private takeFrom(buckets: TokenBuckets, key: string): () => void {
    const waitMs = buckets.take(key);
    if (waitMs > 0) throw new TooManyAttempts(waitMs);
    return () => buckets.giveBack(key);
  }
}
