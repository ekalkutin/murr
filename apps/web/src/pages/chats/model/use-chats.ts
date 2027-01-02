import { createContext, useContext } from 'react';

import type { ChatCommandDto } from '@murr/contracts/daemon/chats';

import type { ChatAgent } from './chats-source';
import type { MachineChats } from './machine-chats';

/** Without the id, which every command gets when it is sent. */
export type NewCommand = ChatCommandDto extends infer Command
  ? Command extends { id: string }
    ? Omit<Command, 'id'>
    : never
  : never;

export type Chats = {
  agents: ChatAgent[];
  openChatsKey: string;
  machines: Record<string, MachineChats>;
  send: (machineId: string, command: NewCommand) => void;
  dismissRejection: (machineId: string, commandId: string) => void;
  reconnect: (machineId: string) => void;
  /** Unsent texts by chat, lost with the page. */
  drafts: Map<string, string>;
};

export const ChatsContext = createContext<Chats | null>(null);

export const useChats = (): Chats => {
  const chats = useContext(ChatsContext);
  if (!chats) throw new Error('ChatsProvider is missing');
  return chats;
};
