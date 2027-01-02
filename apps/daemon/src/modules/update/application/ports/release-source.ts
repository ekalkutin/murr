import type { Release } from '../../domain/index.js';

export abstract class ReleaseSource {
  /** Бросает `ReleaseUnavailable`, если узнать последнюю версию не удалось. */
  public abstract latest(stop?: AbortSignal): Promise<Release>;
}
