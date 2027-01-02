import {
  ChatEvent,
  type ChatCommandDto,
  type ChatEventDto,
} from '@murr/contracts/daemon/chats';

import type {
  ChatMachine,
  ChatsSource,
  MachineConnection,
} from './chats-source';
import {
  initialMachineChats,
  machineChatsReducer,
  type MachineChats,
  type MachineChatsAction,
} from './machine-chats';

/** Without the id, which every command gets when it is sent. */
export type NewCommand = ChatCommandDto extends infer Command
  ? Command extends { id: string }
    ? Omit<Command, 'id'>
    : never
  : never;

type Machines = Record<string, MachineChats>;

/** Chats of all machines. Lives above the pages, so links outlast a move. */
export class ConnectedMachines {
  private machines: Machines = {};
  private readonly connections = new Map<string, MachineConnection>();
  private readonly listeners = new Set<() => void>();
  private readonly onErased: (chatId: string) => void;

  constructor(onErased: (chatId: string) => void) {
    this.onErased = onErased;
  }

  public readonly get = (): Machines => this.machines;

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
    const connection = connect(machine, {
      onState: (link) => this.change(id, { type: 'link-changed', link }),
      onEvent: (event) => this.receive(id, event),
    });
    this.connections.set(id, connection);
    return () => {
      this.connections.delete(id);
      connection.close();
      const { [id]: _closed, ...others } = this.machines;
      this.publish(others);
    };
  }

  public readonly send = (machineId: string, data: NewCommand): void => {
    const command = { ...data, id: crypto.randomUUID() };
    this.change(machineId, {
      type: 'command-sent',
      command,
      sentAt: new Date().toISOString(),
    });
    this.connections.get(machineId)?.send(command);
  };

  public readonly dismissRejection = (
    machineId: string,
    commandId: string,
  ): void => this.change(machineId, { type: 'rejection-dismissed', commandId });

  public readonly reconnect = (machineId: string): void =>
    this.connections.get(machineId)?.reconnect();

  private receive(machineId: string, event: ChatEventDto): void {
    const before = this.machines[machineId]?.chats ?? {};
    this.change(machineId, { type: 'event-received', event });
    if (event.event === ChatEvent.ChatDeleted) this.onErased(event.data.chatId);
    if (event.event === ChatEvent.Snapshot)
      for (const chatId of Object.keys(before))
        if (!this.machines[machineId]?.chats[chatId]) this.onErased(chatId);
  }

  private change(machineId: string, action: MachineChatsAction): void {
    const before = this.machines[machineId] ?? initialMachineChats;
    const after = machineChatsReducer(before, action);
    if (after === before) return;
    // Otherwise a message to an erased chat would be sent again after a break.
    for (const commandId of Object.keys(before.requests))
      if (!after.requests[commandId])
        this.connections.get(machineId)?.forget(commandId);
    this.publish({ ...this.machines, [machineId]: after });
  }

  private publish(machines: Machines): void {
    this.machines = machines;
    for (const listener of this.listeners) listener();
  }
}
