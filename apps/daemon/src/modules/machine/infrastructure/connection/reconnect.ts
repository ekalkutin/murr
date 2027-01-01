import { retry, throwError, timer, type MonoTypeOperatorFunction } from 'rxjs';

import { ConnectionLost } from './connection-lost.exception.js';

const FIRST_DELAY_MS = 1000;
const MAX_DELAY_MS = 60_000;

/** Подключается снова после каждого обрыва. Остальные ошибки пропускает дальше. */
export const reconnect = <T>(
  onDelay: (delayMs: number, reason: string) => void,
): MonoTypeOperatorFunction<T> =>
  retry({
    delay: (error, attempt) => {
      if (!(error instanceof ConnectionLost)) return throwError(() => error);

      const delayMs = reconnectDelayMs(attempt);
      onDelay(delayMs, error.message);
      return timer(delayMs);
    },
    resetOnSuccess: true,
  });

/** Пауза растёт до минуты. Случайная доля разводит машины, оборвавшиеся разом. */
export const reconnectDelayMs = (attempt: number): number => {
  const limitMs = Math.min(FIRST_DELAY_MS * 2 ** (attempt - 1), MAX_DELAY_MS);

  return limitMs * (0.5 + Math.random() / 2);
};
