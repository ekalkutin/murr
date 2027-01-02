import {
  ChatCommand,
  ChatEvent,
  type ChatCommandDto,
  type ChatEventDto,
  type McpServerDto,
} from '@murr/contracts/daemon/chats';

import type { AccountStorage } from '../../../shared/session';

import {
  AgentRequests,
  type AgentAnswer,
  type AgentCommand,
  type AgentCommandData,
} from './agent-requests';
import { dropDraftsOfChat } from './chat-drafts';
import type {
  ChatMachine,
  ChatsSource,
  MachineConnection,
} from './chats-source';
import {
  initialMachineChats,
  machineChatsReducer,
  newMessageOf,
  type MachineChats,
  type MachineChatsAction,
} from './machine-chats';
import { dropUnsent, saveUnsent, unsentMessages } from './unsent-messages';

/** Without the id, which every command gets when it is sent. */
export type NewCommand = ChatCommandDto extends infer Command
  ? Command extends { id: string }
    ? Omit<Command, 'id'>
    : never
  : never;

type Machines = Record<string, MachineChats>;

type McpListener = {
  machineId: string;
  onServers: (servers: McpServerDto[]) => void;
};

/** An answer comes in many small pieces, and the whole chat shows each. */
const UPDATE_MS = 50;

/** Chats of all machines. Lives above the pages, so links outlast a move. */
export class ConnectedMachines {
  private machines: Machines = {};
  private shown: Machines = {};
  private update: ReturnType<typeof setTimeout> | undefined;
  private readonly connections = new Map<string, MachineConnection>();
  private readonly requests = new AgentRequests();
  private readonly listeners = new Set<() => void>();
  private readonly mcpListeners = new Set<McpListener>();
  private readonly storage: AccountStorage;

  constructor(storage: AccountStorage) {
    this.storage = storage;
  }

  public readonly get = (): Machines => this.shown;

  public readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** Returns a function that closes the link and forgets the chats. */
  public connect(
    machine: ChatMachine,
    connect: ChatsSource['connect'],
  ): () => void {
    const { id } = machine;
    this.change(id, {
      type: 'messages-restored',
      messages: unsentMessages(this.storage, id),
    });
    const connection = connect(machine, {
      onState: (link) => this.change(id, { type: 'link-changed', link }),
      onEvent: (event) => this.receive(id, event),
    });
    this.connections.set(id, connection);
    return () => {
      this.connections.delete(id);
      connection.close();
      const { [id]: _closed, ...others } = this.machines;
      this.machines = others;
      this.publish();
    };
  }

  public readonly send = (machineId: string, data: NewCommand): void => {
    const command = { ...data, id: crypto.randomUUID() };
    const sentAt = new Date().toISOString();
    const agentId = this.agentIdOf(machineId, command);
    if (agentId)
      saveUnsent(this.storage, machineId, { agentId, command, sentAt });
    this.pass(machineId, command, sentAt);
  };

  /** With the same id, so the machine runs it once even if it has it already. */
  public readonly sendHeld = (machineId: string, commandId: string): void => {
    const request = this.machines[machineId]?.requests[commandId];
    if (request) this.pass(machineId, request.command, request.sentAt);
  };

  public readonly dismissRejection = (
    machineId: string,
    commandId: string,
  ): void => this.change(machineId, { type: 'rejection-dismissed', commandId });

  public readonly reconnect = (machineId: string): void =>
    this.connections.get(machineId)?.reconnect();

  public readonly askMachine = <Command extends AgentCommand>(
    machineId: string,
    command: Command,
    data: AgentCommandData<Command>,
    signal?: AbortSignal,
  ): Promise<AgentAnswer<Command>> => {
    const connection = this.connections.get(machineId);
    if (!connection) throw new Error('The machine has no agents here');
    return this.requests.ask(connection, command, data, signal);
  };

  /** Tells when they change, also on another device. */
  public readonly watchMcpServers = (
    machineId: string,
    onServers: McpListener['onServers'],
  ): (() => void) => {
    const listener = { machineId, onServers };
    this.mcpListeners.add(listener);
    return () => this.mcpListeners.delete(listener);
  };

  private pass(
    machineId: string,
    command: ChatCommandDto,
    sentAt: string,
  ): void {
    this.change(machineId, { type: 'command-sent', command, sentAt });
    this.connections.get(machineId)?.send(command);
  }

  /** `undefined` for a command without a new message. */
  private agentIdOf(
    machineId: string,
    { command, data }: ChatCommandDto,
  ): string | undefined {
    if (command === ChatCommand.CreateChat) return data.agentId;
    if (command === ChatCommand.SendMessage)
      return this.machines[machineId]?.chats[data.chatId]?.agentId;
    return undefined;
  }

  private receive(machineId: string, event: ChatEventDto): void {
    this.requests.receive(event);
    if (event.event === ChatEvent.McpServersChanged)
      for (const listener of this.mcpListeners)
        if (listener.machineId === machineId)
          listener.onServers(event.data.servers);
    const before = this.machines[machineId]?.chats ?? {};
    this.change(machineId, { type: 'event-received', event });
    if (event.event === ChatEvent.ChatDeleted)
      dropDraftsOfChat(this.storage, event.data.chatId);
    if (event.event === ChatEvent.Snapshot)
      for (const chatId of Object.keys(before))
        if (!this.machines[machineId]?.chats[chatId])
          dropDraftsOfChat(this.storage, chatId);
  }

  private change(machineId: string, action: MachineChatsAction): void {
    const before = this.machines[machineId] ?? initialMachineChats;
    const after = machineChatsReducer(before, action);
    if (after === before) return;
    for (const [commandId, { command }] of Object.entries(before.requests)) {
      const request = after.requests[commandId];
      // Otherwise a message to an erased chat would be sent again after a break.
      if (!request) this.connections.get(machineId)?.forget(commandId);
      if (newMessageOf(command) && (!request || request.isAccepted))
        dropUnsent(this.storage, machineId, commandId);
    }
    this.machines = { ...this.machines, [machineId]: after };
    if (action.type === 'event-received')
      this.update ??= setTimeout(() => this.publish(), UPDATE_MS);
    else this.publish();
  }

  private publish(): void {
    clearTimeout(this.update);
    this.update = undefined;
    this.shown = this.machines;
    for (const listener of this.listeners) listener();
  }
}
