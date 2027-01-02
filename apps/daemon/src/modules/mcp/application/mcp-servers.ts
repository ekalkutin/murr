import { Injectable, Logger } from '@nestjs/common';
import { Subject } from 'rxjs';

import {
  ChatsErrorCode,
  McpLimits,
  type SaveMcpServerDto,
} from '@murr/contracts/daemon/chats';

import {
  isUrlServer,
  toStored,
  type McpServer,
  type McpSignIn,
  type McpUrlServer,
} from '../domain/mcp-server.js';
import { McpException } from '../domain/mcp.exception.js';

import { McpServersStore } from './ports/index.js';

/** MCP-серверы этой машины. Записи не меняются, а заменяются новыми. */
@Injectable()
export class McpServers {
  public readonly changes = new Subject<readonly McpServer[]>();
  private readonly logger = new Logger('MCP');
  private machine: string | null = null;
  /** `null`, если файл не прочитать. */
  private servers: readonly McpServer[] | null = [];

  constructor(private readonly store: McpServersStore) {}

  public get machineId(): string {
    if (!this.machine) throw new Error('The MCP servers are not open yet');
    return this.machine;
  }

  /** Без серверов агенты работать могут, поэтому ошибку не бросает. */
  public open(machineId: string): void {
    this.machine = machineId;
    try {
      this.servers = this.store.load(machineId);
    } catch (error) {
      this.servers = null;
      this.logger.error(`Agents work without MCP servers: ${error}`);
    }
  }

  public forget(): void {
    this.store.delete();
    this.servers = [];
  }

  public list(): readonly McpServer[] {
    if (!this.servers) throw new McpException(ChatsErrorCode.McpUnreadable);
    return this.servers;
  }

  public find(id: string): McpServer | null {
    return this.servers?.find((server) => server.id === id) ?? null;
  }

  public findUrl(id: string): McpUrlServer | null {
    const server = this.find(id);
    return server && isUrlServer(server) ? server : null;
  }

  public ofAgent(agentId: string): McpServer[] {
    return (this.servers ?? []).filter(({ agentIds }) =>
      agentIds.includes(agentId),
    );
  }

  public save(request: SaveMcpServerDto): McpServer {
    const servers = this.list();
    const { serverId, name } = request;
    if (servers.some((one) => one.name === name && one.id !== serverId))
      throw new McpException(ChatsErrorCode.McpNameTaken);

    const previous = this.find(serverId);
    if (!previous && servers.length >= McpLimits.serversMaxCount)
      throw new McpException(ChatsErrorCode.McpServersFull);

    const server = toStored(request, previous);
    this.replace(
      previous
        ? servers.map((one) => (one === previous ? server : one))
        : [...servers, server],
    );
    return server;
  }

  public remove(id: string): void {
    const servers = this.list();
    if (this.find(id)) this.replace(servers.filter((one) => one.id !== id));
  }

  /** `null` заканчивает вход. */
  public setSignIn(id: string, signIn: McpSignIn | null): void {
    this.changeUrl(id, { signIn, asksToSignIn: true });
  }

  /**
   * Ставит продлённый вход на место прежнего, если его не закончили и не начали
   * заново. Прежний больше не действует, поэтому и сбой записи не повод терять
   * новый.
   */
  public renewSignIn(previous: McpSignIn, next: McpSignIn): boolean {
    const server = this.ofSignIn(previous);
    if (!server) return false;

    const servers = this.withChangedUrl(server.id, { signIn: next });
    this.servers = servers;
    try {
      this.store.save(this.machineId, servers);
    } catch (error) {
      this.logger.error(
        `The sign-in to ${server.name} will end with a restart: ${error}`,
      );
    }
    return true;
  }

  /** Если его не успели начать заново. */
  public endSignIn(signIn: McpSignIn): void {
    const server = this.ofSignIn(signIn);
    if (server) this.setSignIn(server.id, null);
  }

  /** Сервер просит войти, хотя раньше работал и так. */
  public askToSignIn(id: string): void {
    if (this.findUrl(id)?.connection.asksToSignIn === false)
      this.changeUrl(id, { asksToSignIn: true });
  }

  private ofSignIn(signIn: McpSignIn): McpServer | undefined {
    return this.servers?.find(
      (server) => isUrlServer(server) && server.connection.signIn === signIn,
    );
  }

  private changeUrl(
    id: string,
    change: Partial<McpUrlServer['connection']>,
  ): void {
    this.replace(this.withChangedUrl(id, change));
  }

  private withChangedUrl(
    id: string,
    change: Partial<McpUrlServer['connection']>,
  ): McpServer[] {
    return this.list().map((server) =>
      server.id === id && isUrlServer(server)
        ? { ...server, connection: { ...server.connection, ...change } }
        : server,
    );
  }

  private replace(servers: readonly McpServer[]): void {
    this.store.save(this.machineId, servers);
    this.servers = servers;
    this.changes.next(servers);
  }
}
