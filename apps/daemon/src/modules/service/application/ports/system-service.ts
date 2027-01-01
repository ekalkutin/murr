/** Служба ОС, которая запускает `murr start` вместе с системой. */
export abstract class SystemService {
  /** Повторный вызов обновляет службу и перезапускает daemon. */
  public abstract install(): Promise<void>;
  public abstract uninstall(): Promise<void>;
}
