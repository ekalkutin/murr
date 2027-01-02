import type { NewMcpConnectionDto } from '@murr/contracts/daemon/chats';

import { Executables } from '../../runtime/index.js';
import { McpServers } from '../application/mcp-servers.js';
import { McpSignIns } from '../application/mcp-sign-ins.js';
import { McpTokens } from '../application/mcp-tokens.js';
import { AgentConnections } from '../infrastructure/agent-connections.js';
import { McpAuthorizationImpl } from '../infrastructure/mcp-authorization.impl.js';
import { McpConnectionsImpl } from '../infrastructure/mcp-connections.impl.js';
import { McpProxy } from '../infrastructure/mcp-proxy.js';
import { McpServersStoreImpl } from '../infrastructure/mcp-servers-store.impl.js';
import { McpUpstream } from '../infrastructure/mcp-upstream.js';
import { ReturnListenerImpl } from '../infrastructure/return-listener.impl.js';

export const MACHINE_ID = '5b0c9f0e-7f57-4f0c-8a53-6f1f8a3c9d21';
export const WEB = { to: 'web', origin: 'https://murr.example.com' } as const;

/** Модуль целиком, с файлом в `directory`. */
export const openMcp = (
  directory: string,
  { returnUrl, googleOrigin }: { returnUrl?: URL; googleOrigin?: string } = {},
) => {
  const executables = new Executables(async () => process.env.PATH ?? '');
  const servers = new McpServers(new McpServersStoreImpl(directory));
  const authorization = new McpAuthorizationImpl(googleOrigin);
  const tokens = new McpTokens(servers, authorization);
  const upstream = new McpUpstream(servers, tokens);
  const proxy = new McpProxy(servers, upstream);
  const connections = new McpConnectionsImpl(upstream, executables);
  const signIns = new McpSignIns(
    servers,
    authorization,
    connections,
    new ReturnListenerImpl(returnUrl),
  );
  servers.open(MACHINE_ID);
  return {
    servers,
    signIns,
    connections,
    proxy,
    agents: new AgentConnections(servers, proxy, executables),
  };
};

export const connectionTo = (
  url: string,
  changes: Partial<Extract<NewMcpConnectionDto, { type: 'url' }>> = {},
): NewMcpConnectionDto => ({
  type: 'url',
  url,
  query: [],
  headers: [],
  app: null,
  ...changes,
});
