import type { Machine } from '../../domain/entities/index.js';

/** Привязка этой машины, сохранённая между запусками daemon. */
export abstract class PairingStore {
  /**
   * `null`, если машина ещё не привязана. Бросает `PairingUnreadable`, если
   * привязка повреждена.
   */
  public abstract load(): Promise<Machine | null>;
  public abstract save(machine: Machine): Promise<void>;
  /** Дописывает аккаунт в привязку этой машины, если его там ещё нет. */
  public abstract rememberAccount(
    machine: Machine,
    accountId: string,
  ): Promise<void>;
  public abstract delete(machine: Machine): Promise<void>;
}
