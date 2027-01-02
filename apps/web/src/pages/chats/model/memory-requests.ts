import {
  ChatCommand,
  ChatEvent,
  type ChatCommandDto,
  type ChatEventDto,
  type ChatsErrorCode,
  type ListMemoryDto,
  type LoadMemoryDto,
  type MemoryListedDto,
  type MemoryLoadedDto,
  type MemorySavedDto,
  type SaveMemoryDto,
} from '@murr/contracts/daemon/chats';

import type { MachineConnection } from './chats-source';

type Exchange = {
  [ChatCommand.ListMemory]: { data: ListMemoryDto; answer: MemoryListedDto };
  [ChatCommand.LoadMemory]: { data: LoadMemoryDto; answer: MemoryLoadedDto };
  [ChatCommand.SaveMemory]: { data: SaveMemoryDto; answer: MemorySavedDto };
};

export type MemoryCommand = keyof Exchange;
export type MemoryData<Command extends MemoryCommand> =
  Exchange[Command]['data'];
export type MemoryAnswer<Command extends MemoryCommand> =
  Exchange[Command]['answer'];

export class MemoryRefusal extends Error {
  readonly code: ChatsErrorCode;

  constructor(code: ChatsErrorCode) {
    super(code);
    this.code = code;
  }
}

type Waiting = {
  resolve: (answer: MemoryAnswer<MemoryCommand>) => void;
  reject: (refusal: MemoryRefusal) => void;
};

/** Apart from the chats, whose state and storage must not get the memory. */
export class MemoryRequests {
  private readonly waiting = new Map<string, Waiting>();

  /** After a break the command goes out again, so the answer may take long. */
  public ask<Command extends MemoryCommand>(
    connection: MachineConnection,
    command: Command,
    data: MemoryData<Command>,
    signal?: AbortSignal,
  ): Promise<MemoryAnswer<Command>> {
    const id = crypto.randomUUID();
    signal?.addEventListener('abort', () => {
      if (this.waiting.delete(id)) connection.forget(id);
    });
    return new Promise<MemoryAnswer<MemoryCommand>>((resolve, reject) => {
      this.waiting.set(id, { resolve, reject });
      connection.send({ id, command, data } as ChatCommandDto);
    }) as Promise<MemoryAnswer<Command>>;
  }

  public receive(event: ChatEventDto): void {
    switch (event.event) {
      case ChatEvent.MemoryListed:
      case ChatEvent.MemoryLoaded:
      case ChatEvent.MemorySaved:
        return this.take(event.data.commandId)?.resolve(event.data);
      case ChatEvent.CommandRejected:
        return this.take(event.data.commandId)?.reject(
          new MemoryRefusal(event.data.code),
        );
    }
  }

  private take(commandId: string): Waiting | undefined {
    const waiting = this.waiting.get(commandId);
    this.waiting.delete(commandId);
    return waiting;
  }
}
