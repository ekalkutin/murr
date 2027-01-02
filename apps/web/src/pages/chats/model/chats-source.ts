import type {
  ChatCommandDto,
  ChatEventDto,
} from '@murr/contracts/daemon/chats';
import type { AgentDto } from '@murr/contracts/server/agents';
import type { MachineDto } from '@murr/contracts/server/machines';

export const ConnectionStatus = {
  Connecting: 'connecting',
  Online: 'online',
  Offline: 'offline',
} as const;
export type ConnectionStatus =
  (typeof ConnectionStatus)[keyof typeof ConnectionStatus];

/** Why the browser cannot reach a machine that is switched on. */
export const OfflineReason = {
  NetworkBlocked: 'network-blocked',
  TimedOut: 'timed-out',
} as const;
export type OfflineReason = (typeof OfflineReason)[keyof typeof OfflineReason];

export type Connection =
  | { status: typeof ConnectionStatus.Connecting }
  | { status: typeof ConnectionStatus.Online }
  | { status: typeof ConnectionStatus.Offline; reason: OfflineReason };

export type ChatAgent = Pick<
  AgentDto,
  'id' | 'name' | 'description' | 'avatar'
> & {
  /**
   * The chat that the agent always has. Known before its first message, which
   * creates it with this id. The contract has no such chat yet.
   */
  mainChatId: string;
  /** Keeps the chats of the agent. `null` after it is unpaired. */
  machine: Pick<MachineDto, 'id' | 'name'> | null;
};

export type MachineListener = {
  onConnection: (connection: Connection) => void;
  onEvent: (event: ChatEventDto) => void;
};

/** The only way the screen gets data, so that another source can replace the mock. */
export type ChatsSource = {
  /** Where the device keeps open tabs. Another source must have another key. */
  openChatsKey: string;
  loadAgents: () => Promise<ChatAgent[]>;
  /** Returns a function that disconnects. */
  connect: (machineId: string, listener: MachineListener) => () => void;
  reconnect: (machineId: string) => void;
  send: (machineId: string, command: ChatCommandDto) => void;
};
