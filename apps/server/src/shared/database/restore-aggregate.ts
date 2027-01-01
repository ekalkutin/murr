import { DomainException } from '../kernel/index.js';

/** Испорченная строка в базе — сбой сервера, а не ошибка клиента. */
export const restoreAggregate = <T>(reconstitute: () => T): T => {
  try {
    return reconstitute();
  } catch (error) {
    if (!(error instanceof DomainException)) throw error;
    throw new Error('Stored data is corrupted', { cause: error });
  }
};
