import { McpServer } from '@modelcontextprotocol/server';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';

import { MURR_VERSION } from '../../../../shared/murr-version.js';
import { registerUpdateMemory } from '../../../memory/index.js';

import { AGENT_TOOLS_SERVER, type AgentTools } from './agent-tools.js';
import { registerAskUser } from './register-ask-user.js';

export const createAgentToolsServer = ({
  asksUser,
  memoryOf,
}: AgentTools): McpServer => {
  const server = new McpServer({
    name: AGENT_TOOLS_SERVER,
    version: MURR_VERSION,
  });
  if (asksUser) registerAskUser(server);
  if (memoryOf) registerUpdateMemory(server, memoryOf);
  return server;
};

/** Работает, пока runtime не закроет stdin. */
export const serveAgentTools = async (tools: AgentTools): Promise<void> => {
  const server = createAgentToolsServer(tools);
  const closed = Promise.withResolvers<void>();
  server.server.onclose = () => closed.resolve();
  await server.connect(new StdioServerTransport());
  await closed.promise;
};
