import type {
  ChatCommandDto,
  ChatEventDto,
} from '@murr/contracts/daemon/chats';
import type { AgentDto } from '@murr/contracts/server/agents';
import type { MachineDto } from '@murr/contracts/server/machines';
import type { LinkState } from '@murr/link/client';

import type { AccountStorage } from '../../../shared/session';

/** `publicKey` tells the machine from somebody who answers in its place. */
export type ChatMachine = Pick<MachineDto, 'id' | 'publicKey'>;

export type ChatAgent = Pick<
  AgentDto,
  'id' | 'name' | 'description' | 'avatar'
> & {
  /** Known before its first message, which creates the chat with this id. */
  mainChatId: string;
  /** Keeps the chats of the agent. `null` after it is unpaired. */
  machine: (ChatMachine & Pick<MachineDto, 'name'>) | null;
};

export type ChatAgents = {
  /** Missing until they load. Stay when a later load fails. */
  agents?: ChatAgent[];
  hasFailed: boolean;
  retry: () => void;
};

export type MachineListener = {
  onState: (state: LinkState) => void;
  onEvent: (event: ChatEventDto) => void;
};

/** Subscribes to the chats itself and delivers every command, breaks included. */
export type MachineConnection = {
  send: (command: ChatCommandDto) => void;
  /** Does not send the command again after a break. */
  forget: (commandId: string) => void;
  reconnect: () => void;
  close: () => void;
};

/** The only way the screen gets data, so that the mock can replace machines. */
export type ChatsSource = ChatAgents & {
  storage: AccountStorage;
  connect: (
    machine: ChatMachine,
    listener: MachineListener,
  ) => MachineConnection;
};
