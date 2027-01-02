import type { McpServerCheckedDto } from '@murr/contracts/daemon/chats';

import type { McpServer, McpUrlServer } from '../../domain/mcp-server.js';

import type { SignInChallenge } from './mcp-authorization.js';

export type McpCheck = Omit<McpServerCheckedDto, 'commandId'>;

export abstract class McpConnections {
  /** Подключается так же, как агент. */
  public abstract check(server: McpServer): Promise<McpCheck>;
  /** Обращается к серверу без входа. */
  public abstract challengeOf(server: McpUrlServer): Promise<SignInChallenge>;
}
