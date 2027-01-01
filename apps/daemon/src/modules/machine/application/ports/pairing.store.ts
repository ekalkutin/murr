import type { Machine } from '../../domain/entities/index.js';

/** Привязка этой машины, сохранённая между запусками daemon. */
export abstract class PairingStore {
  /** `null`, если машина ещё не привязана. */
  public abstract load(): Promise<Machine | null>;
  public abstract save(machine: Machine): Promise<void>;
  public abstract delete(machine: Machine): Promise<void>;
}
