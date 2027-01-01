import type { PairingCode } from '../../domain/entities/index.js';

export abstract class PairingCodeRepository {
  public abstract save(code: PairingCode): Promise<void>;
  /** Находит код и сразу удаляет, поэтому второй раз его не получить. */
  public abstract take(value: string): Promise<PairingCode | null>;
  public abstract deleteExpired(): Promise<void>;
}
