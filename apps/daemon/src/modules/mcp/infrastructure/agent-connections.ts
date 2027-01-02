import { hash } from 'node:crypto';

import { Injectable } from '@nestjs/common';

import { McpSignInStatus } from '@murr/contracts/daemon/chats';

import { Executables, type RuntimeMcpServer } from '../../runtime/index.js';
import { McpServers } from '../application/mcp-servers.js';
import {
  isUrlServer,
  signInStatusOf,
  type McpCommandServer,
  type McpServer,
} from '../domain/mcp-server.js';

import { McpProxy } from './mcp-proxy.js';

/** Серверы одной сессии агента. */
export type AgentConnection = Readonly<{
  servers: readonly RuntimeMcpServer[];
  /** Имена серверов, в которые нужно войти. */
  needingSignIn: readonly string[];
  /** Имена серверов, программ которых на машине нет. */
  notFound: readonly string[];
  /** Программу прокси не остановит: она работает, пока открыта сессия. */
  hasLostProgram: () => boolean;
  close: () => void;
}>;

/**
 * Так серверы видит агент. С другими именами они совпали бы с серверами из
 * настроек пользователя, а с ними и разрешения, которые он тем дал.
 */
const nameFor = ({ name }: McpServer): string => `murr-${name}`;

@Injectable()
export class AgentConnections {
  constructor(
    private readonly servers: McpServers,
    private readonly proxy: McpProxy,
    private readonly executables: Executables,
  ) {}

  /** Меняется, когда сессию нужно открыть заново. */
  public versionFor(agentId: string): string {
    const servers = this.servers.ofAgent(agentId).map((server) => {
      if (!isUrlServer(server)) return { ...server, agentIds: [] };
      const { url, query, headers } = server.connection;
      return [nameFor(server), url, query, headers, needsSignIn(server)];
    });
    return hash('sha256', JSON.stringify(servers));
  }

  public async open(agentId: string): Promise<AgentConnection> {
    const chosen = this.servers.ofAgent(agentId);
    const ready = chosen.filter((server) => !needsSignIn(server));
    const byUrl = ready.filter(isUrlServer);
    const access = byUrl.length ? await this.proxy.open(agentId) : null;
    const programs = ready.filter(
      (server): server is McpCommandServer => !isUrlServer(server),
    );
    const commands = await Promise.all(
      programs.map(async (server) => this.toStdio(server)),
    );

    return {
      servers: [
        ...byUrl.map((server) => ({
          type: 'http' as const,
          name: nameFor(server),
          url: access!.urlOf(server.id),
          headers: [{ name: 'Authorization', value: `Bearer ${access!.key}` }],
        })),
        ...commands.filter((command) => command !== null),
      ],
      needingSignIn: chosen.filter(needsSignIn).map(nameFor),
      notFound: programs.filter((_, index) => !commands[index]).map(nameFor),
      hasLostProgram: () => {
        const left = this.servers.ofAgent(agentId);
        return programs.some(({ id }) => !left.some((one) => one.id === id));
      },
      close: () => access?.close(),
    };
  }

  private async toStdio(
    server: McpCommandServer,
  ): Promise<RuntimeMcpServer | null> {
    const { command, args, env } = server.connection;
    const program = await this.executables.find(command);
    return (
      program && {
        type: 'stdio',
        name: nameFor(server),
        command: program.path,
        args,
        env,
      }
    );
  }
}

const needsSignIn = (server: McpServer): boolean =>
  isUrlServer(server) &&
  signInStatusOf(server.connection) === McpSignInStatus.Needed;
