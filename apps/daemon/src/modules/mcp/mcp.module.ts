import { Module } from '@nestjs/common';

import { murrHome } from '../../shared/murr-home.js';
import { RuntimeModule } from '../runtime/index.js';

import { McpServers } from './application/mcp-servers.js';
import { McpSignIns } from './application/mcp-sign-ins.js';
import { McpTokens } from './application/mcp-tokens.js';
import {
  McpAuthorization,
  McpConnections,
  McpServersStore,
  ReturnListener,
} from './application/ports/index.js';
import { AgentConnections } from './infrastructure/agent-connections.js';
import { McpAuthorizationImpl } from './infrastructure/mcp-authorization.impl.js';
import { McpConnectionsImpl } from './infrastructure/mcp-connections.impl.js';
import { McpProxy } from './infrastructure/mcp-proxy.js';
import { McpServersStoreImpl } from './infrastructure/mcp-servers-store.impl.js';
import { McpUpstream } from './infrastructure/mcp-upstream.js';
import { ReturnListenerImpl } from './infrastructure/return-listener.impl.js';

@Module({
  imports: [RuntimeModule],
  providers: [
    McpServers,
    McpSignIns,
    McpTokens,
    McpUpstream,
    McpProxy,
    AgentConnections,
    { provide: McpConnections, useClass: McpConnectionsImpl },
    {
      provide: McpAuthorization,
      useFactory: () => new McpAuthorizationImpl(),
    },
    { provide: ReturnListener, useFactory: () => new ReturnListenerImpl() },
    {
      provide: McpServersStore,
      useFactory: () => new McpServersStoreImpl(murrHome()),
    },
  ],
  exports: [AgentConnections, McpConnections, McpServers, McpSignIns],
})
export class McpModule {}
