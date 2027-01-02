import { createContext, useContext } from 'react';

import type { AccountStorage } from '../../../shared/session';

import type { ChatAgent, ChatAgents } from './chats-source';
import type { ConnectedMachines, NewCommand } from './connected-machines';
import type { MachineChats } from './machine-chats';

export type Chats = ChatAgents & {
  storage: AccountStorage;
  machines: Record<string, MachineChats>;
  send: (machineId: string, command: NewCommand) => void;
  /** What was left unconfirmed when the page closed. */
  sendHeld: (machineId: string, commandId: string) => void;
  askMachine: ConnectedMachines['askMachine'];
  watchMcpServers: ConnectedMachines['watchMcpServers'];
  dismissRejection: (machineId: string, commandId: string) => void;
  reconnect: (machineId: string) => void;
};

export const ChatsContext = createContext<Chats | null>(null);

export const useChatsState = (): Chats => {
  const chats = useContext(ChatsContext);
  if (!chats) throw new Error('Chats are available only inside ChatsProvider');
  return chats;
};

/** For everything below `ChatsPage`, which waits for the agents. */
export const useChats = (): Chats & { agents: ChatAgent[] } => {
  const { agents, ...rest } = useChatsState();
  if (!agents) throw new Error('The agents have not been loaded yet');
  return { ...rest, agents };
};
