import type { RuntimeKind } from '@murr/contracts/server/machines';

export type RuntimeLock = Readonly<{ release: () => void }>;

/**
 * Не даёт обновлять runtime, пока на нём работает агент, и наоборот. Действует
 * на все процессы Murr этого пользователя и пропадает вместе с процессом.
 */
export abstract class RuntimeLocks {
  /** Таких может быть много. `null`, если runtime обновляется. */
  public abstract lockForWork(kind: RuntimeKind): RuntimeLock | null;
  /** `null`, если на нём работают или его уже обновляют. */
  public abstract lockForUpdate(kind: RuntimeKind): RuntimeLock | null;
}
