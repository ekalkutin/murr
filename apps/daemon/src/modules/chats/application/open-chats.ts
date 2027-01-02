import { AgentSessions } from './agent-sessions/index.js';
import type {
  AgentMemory,
  AgentRuntime,
  AgentSkills,
  ChatStore,
  MachineMcpServers,
} from './ports/index.js';
import {
  ConnectClientUseCase,
  DeleteAgentChatsUseCase,
  EraseDeletedChatsUseCase,
  ExecuteAgentFilesCommandUseCase,
  ExecuteChatCommandUseCase,
  ExecuteMcpCommandUseCase,
  RestoreAgentUseCase,
  ShutDownChatsUseCase,
  StartChatsUseCase,
} from './use-cases/index.js';

/** Всё, что работает с одной открытой базой. */
export const openChats = (
  store: ChatStore,
  runtime: AgentRuntime,
  memory: AgentMemory,
  skills: AgentSkills,
  mcpServers: MachineMcpServers,
) => {
  const sessions = new AgentSessions(store, runtime);
  const eraseDeletedChats = new EraseDeletedChatsUseCase(store);
  const startChats = new StartChatsUseCase(store, eraseDeletedChats);

  return {
    store,
    sessions,
    startChats,
    eraseDeletedChats,
    connectClient: new ConnectClientUseCase(
      store,
      sessions,
      new ExecuteChatCommandUseCase(store, sessions),
      new ExecuteAgentFilesCommandUseCase(memory, skills),
      new ExecuteMcpCommandUseCase(mcpServers),
      mcpServers,
      startChats,
    ),
    deleteAgentChats: new DeleteAgentChatsUseCase(
      store,
      sessions,
      eraseDeletedChats,
    ),
    restoreAgent: new RestoreAgentUseCase(store),
    shutDownChats: new ShutDownChatsUseCase(
      startChats,
      sessions,
      eraseDeletedChats,
    ),
  };
};

export type OpenChats = ReturnType<typeof openChats>;
