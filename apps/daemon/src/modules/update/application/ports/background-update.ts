/** Запускает `murr update` отдельно от daemon: установщик его перезапустит. */
export abstract class BackgroundUpdate {
  /** Без службы перезапустить daemon после обновления некому. */
  public abstract readonly isSupported: boolean;
  /**
   * После удачного обновления этот процесс уже остановлен, поэтому
   * возвращается, только если что-то пошло не так.
   */
  public abstract run(): Promise<void>;
}
