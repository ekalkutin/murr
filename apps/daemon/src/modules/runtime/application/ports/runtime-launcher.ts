import type { RuntimeKind } from '@murr/contracts/server/machines';

import type { RuntimeSession } from './runtime-session.js';

export type OpenRuntimeSessionOptions = Readonly<{
  /** Абсолютный путь к папке, в которой работает агент. */
  folder: string;
  /** Дополняют системный промпт runtime. */
  instructions?: string;
  /** Продолжает эту сессию вместо новой. */
  sessionId?: string;
}>;

/** Открывает сессии одного вида runtime, через ACP или иначе. */
export abstract class RuntimeLauncher {
  public abstract readonly kind: RuntimeKind;
  public abstract open(
    options: OpenRuntimeSessionOptions,
  ): Promise<RuntimeSession>;
}

export const RUNTIME_LAUNCHERS = Symbol('RUNTIME_LAUNCHERS');
