import type { Release } from '../../domain/index.js';

export abstract class Installer {
  /** Спрашивает пароль в терминале, если он нужен. Бросает `UpdateFailed`. */
  public abstract install(release: Release): Promise<void>;
}
