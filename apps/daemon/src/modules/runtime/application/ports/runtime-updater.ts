import type { RuntimeKind } from '@murr/contracts/server/machines';

/** Ставит последнюю версию одного вида runtime, даже если его ещё нет. */
export abstract class RuntimeUpdater {
  public abstract readonly kind: RuntimeKind;
  /**
   * Бросает ошибку, если обновить не удалось. После отмены завершается, только
   * когда остановлены все его процессы.
   */
  public abstract update(signal: AbortSignal): Promise<void>;
}

export const RUNTIME_UPDATERS = Symbol('RUNTIME_UPDATERS');
