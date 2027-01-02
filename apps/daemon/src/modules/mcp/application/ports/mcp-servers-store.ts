import type { McpServer } from '../../domain/mcp-server.js';

/** Серверы вместе с ключами. Лежат только на этой машине. */
export abstract class McpServersStore {
  /**
   * Серверы другой машины удаляет. Если файл не прочитать, бросает ошибку и
   * оставляет его как есть: в нём ключи, которых больше нигде нет.
   */
  public abstract load(machineId: string): McpServer[];
  public abstract save(machineId: string, servers: readonly McpServer[]): void;
  public abstract delete(): void;
}
