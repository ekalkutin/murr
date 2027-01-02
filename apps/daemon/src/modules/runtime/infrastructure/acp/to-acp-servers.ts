import type { McpServer } from '@agentclientprotocol/sdk/experimental/v2';

import type { RuntimeMcpServer } from '../../application/ports/index.js';

export const toAcpServers = (
  servers: readonly RuntimeMcpServer[],
): McpServer[] => servers.map((server) => ({ ...server }));
