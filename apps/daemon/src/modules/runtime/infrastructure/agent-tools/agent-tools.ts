import type { McpServer } from '@agentclientprotocol/sdk/experimental/v2';

import { murrProgram } from '../../../../shared/murr-program.js';

/** Имя, под которым инструменты Murr видят runtime. */
export const AGENT_TOOLS_SERVER = 'murr';
/** Команда Murr, которая их обслуживает. */
export const AGENT_TOOLS_COMMAND = 'agent-tools';
export const ASK_USER_FLAG = '--ask-user';
export const MEMORY_OF_FLAG = '--memory-of';

export type AgentTools = Readonly<{
  asksUser?: boolean;
  /** Папка агента, если у него есть память. */
  memoryOf?: string;
}>;

/** Пустой список, если давать нечего: лишний процесс занимал бы память. */
export const agentToolsServers = ({
  asksUser,
  memoryOf,
}: AgentTools): McpServer[] => {
  const flags = [
    ...(asksUser ? [ASK_USER_FLAG] : []),
    ...(memoryOf ? [MEMORY_OF_FLAG, memoryOf] : []),
  ];
  if (!flags.length) return [];
  return [
    {
      type: 'stdio',
      name: AGENT_TOOLS_SERVER,
      ...murrProgram(AGENT_TOOLS_COMMAND, ...flags),
    },
  ];
};
