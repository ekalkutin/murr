import type { Observable } from 'rxjs';

import type {
  McpServerCheckedDto,
  McpServerDto,
  SaveMcpServerDto,
  StartMcpSignInDto,
} from '@murr/contracts/daemon/chats';

/** MCP-серверы машины, без ключей. Отказывает исключением `CommandRejected`. */
export abstract class MachineMcpServers {
  /** Все серверы после каждой перемены. */
  public abstract readonly changes: Observable<McpServerDto[]>;
  public abstract list(): Promise<McpServerDto[]>;
  public abstract save(server: SaveMcpServerDto): Promise<McpServerDto>;
  public abstract remove(serverId: string): Promise<void>;
  public abstract check(
    serverId: string,
  ): Promise<Omit<McpServerCheckedDto, 'commandId'>>;
  /** Возвращает адрес страницы, на которой входит пользователь. */
  public abstract startSignIn(request: StartMcpSignInDto): Promise<string>;
  /** `query` — с чем браузер вернулся с той страницы. */
  public abstract finishSignIn(query: string): Promise<McpServerDto>;
  public abstract signOut(serverId: string): Promise<McpServerDto>;
}
