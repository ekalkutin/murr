/** Не даёт запустить на компьютере второй daemon с той же привязкой. */
export abstract class DaemonLock {
  /** Бросает `DaemonAlreadyRunning`, если daemon уже работает. */
  public abstract acquire(): Promise<void>;
  public abstract readonly isAcquired: boolean;
  public abstract release(): Promise<void>;
}
