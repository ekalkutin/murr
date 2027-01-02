import type { PermissionMode } from '@murr/contracts/server/agents';
import type { RuntimeKind } from '@murr/contracts/server/machines';

import type { RuntimeSession } from './runtime-session.js';

type NamedValue = Readonly<{ name: string; value: string }>;

/** MCP-сервер, который даёт агенту Murr, а не настройки самого runtime. */
export type RuntimeMcpServer =
  | Readonly<{
      type: 'stdio';
      name: string;
      /** Полный путь: runtime ищет программы не там, где терминал. */
      command: string;
      args: string[];
      env: NamedValue[];
    }>
  | Readonly<{
      type: 'http';
      name: string;
      url: string;
      headers: NamedValue[];
    }>;

export type OpenRuntimeSessionOptions = Readonly<{
  /** Абсолютный путь к папке, в которой работает агент. */
  folder: string;
  /** Остальные папки, которые ему доступны. Они должны существовать. */
  additionalFolders?: readonly string[];
  permissionMode: PermissionMode;
  /** Дополняют системный промпт runtime. */
  instructions?: string;
  /** Даёт инструмент, который меняет память в `folder`. */
  hasMemory?: boolean;
  mcpServers?: readonly RuntimeMcpServer[];
  /** Продолжает эту сессию вместо новой. */
  sessionId?: string;
  /** Сразу завершает процессы, даже если сессия ещё открывается. */
  signal?: AbortSignal;
}>;

/** Открывает сессии одного вида runtime, через ACP или иначе. */
export abstract class RuntimeLauncher {
  public abstract readonly kind: RuntimeKind;
  /** Бросает `RuntimeSessionNotFoundException`, если продолжать нечего. */
  public abstract open(
    options: OpenRuntimeSessionOptions,
  ): Promise<RuntimeSession>;
}

export const RUNTIME_LAUNCHERS = Symbol('RUNTIME_LAUNCHERS');
