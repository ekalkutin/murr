import type { DatabaseSync } from 'node:sqlite';

import { Subject } from 'rxjs';

import {
  ChatCommand,
  ChatEvent,
  chatEventSchema,
  CHATS_PROTOCOL_VERSION,
  type ChatCommandDto,
  type ChatEventDto,
  type ChatsCursorDto,
  type ReceivedChatItemDto,
} from '@murr/contracts/daemon/chats';

import { AgentSessions } from '../application/agent-sessions/index.js';
import {
  ConnectClientUseCase,
  DeleteAgentChatsUseCase,
  DeleteAllChatsUseCase,
  EraseDeletedChatsUseCase,
  ExecuteChatCommandUseCase,
  ShutDownChatsUseCase,
  StartChatsUseCase,
} from '../application/use-cases/index.js';
import { ChatStoreImpl, openDatabase } from '../infrastructure/index.js';

import { FakeAgentRuntime } from './fake-agent-runtime.js';

/** Команда без `id`, как её составляет клиент. */
type NewCommand = ChatCommandDto extends infer Command
  ? Command extends ChatCommandDto
    ? Omit<Command, 'id'>
    : never
  : never;

/** Очередь доставки работает на микрозадачах, таймер ждёт их все. */
export const settle = () => new Promise((resolve) => setTimeout(resolve));

export class TestClient {
  public readonly events: ChatEventDto[] = [];
  public isDisconnected = false;
  private readonly commands = new Subject<unknown>();
  private readonly connection;

  constructor(connect: ConnectClientUseCase) {
    this.connection = connect
      .execute(this.commands)
      // Заодно проверяет, что события соответствуют контракту.
      .subscribe({
        next: (event) => this.events.push(chatEventSchema.parse(event)),
        complete: () => (this.isDisconnected = true),
      });
  }

  /** Возвращает код отказа или `null`. */
  public send(command: NewCommand, id: string = crypto.randomUUID()) {
    return this.sendRaw({ ...command, id });
  }

  /** Отправляет что угодно, в том числе неверную команду. */
  public sendRaw(input: unknown) {
    const before = this.events.length;
    this.commands.next(input);
    const rejected = this.events
      .slice(before)
      .find((event) => event.event === ChatEvent.CommandRejected);
    return rejected?.data.code ?? null;
  }

  public subscribe(
    cursor: ChatsCursorDto | null = null,
    protocolVersion = CHATS_PROTOCOL_VERSION,
  ) {
    return this.send({
      command: ChatCommand.Subscribe,
      data: { protocolVersion, cursor },
    });
  }

  public disconnect(): void {
    this.connection.unsubscribe();
  }

  public of<Name extends ChatEvent>(name: Name) {
    return this.events.filter(
      (event): event is Extract<ChatEventDto, { event: Name }> =>
        event.event === name,
    );
  }

  public loadItems(
    chatId: string,
    beforePosition: number | null = null,
  ): ReceivedChatItemDto[] {
    this.send({
      command: ChatCommand.LoadItems,
      data: { chatId, beforePosition },
    });
    return this.of(ChatEvent.ItemsLoaded).at(-1)?.data.items ?? [];
  }

  /** Позиция, до которой клиент всё получил. */
  public get cursor(): ChatsCursorDto {
    const snapshot = this.of(ChatEvent.Snapshot).at(-1);
    if (!snapshot) throw new Error('The client has no snapshot');
    const last = this.events.findLast((event) => 'seq' in event.data);
    const { storeId, seq } = snapshot.data.cursor;
    return {
      storeId,
      seq: last && 'seq' in last.data ? Math.max(seq, last.data.seq) : seq,
    };
  }
}

export const MACHINE_ID = '5b0c9f0e-7f57-4f0c-8a53-6f1f8a3c9d21';

/** Один запуск daemon над файлом базы. */
export class TestDaemon {
  public readonly runtime = new FakeAgentRuntime();
  public readonly store: ChatStoreImpl;
  public readonly deleteAgentChats: DeleteAgentChatsUseCase;
  public readonly deleteAllChats: DeleteAllChatsUseCase;
  public readonly shutDownChats: ShutDownChatsUseCase;
  public readonly startChats: StartChatsUseCase;
  /** Без сбоев записи всё готово сразу, ждать не нужно. */
  public readonly started: Promise<void>;
  private readonly eraseDeletedChats: EraseDeletedChatsUseCase;
  private readonly connect: ConnectClientUseCase;
  private readonly database: DatabaseSync;

  constructor(path: string, machineId = MACHINE_ID) {
    this.database = openDatabase({
      path,
      machineId,
      lock: { isAcquired: true },
    });
    this.store = new ChatStoreImpl(this.database);
    const sessions = new AgentSessions(this.store, this.runtime);
    const eraser = new EraseDeletedChatsUseCase(this.store);
    this.eraseDeletedChats = eraser;
    this.startChats = new StartChatsUseCase(this.store, eraser);

    this.deleteAgentChats = new DeleteAgentChatsUseCase(
      this.store,
      sessions,
      eraser,
    );
    this.deleteAllChats = new DeleteAllChatsUseCase(
      this.store,
      sessions,
      eraser,
    );
    this.shutDownChats = new ShutDownChatsUseCase(sessions, eraser);
    this.connect = new ConnectClientUseCase(
      this.store,
      sessions,
      new ExecuteChatCommandUseCase(this.store, sessions),
      this.startChats,
    );
    this.started = this.startChats.execute(machineId);
  }

  public openClient(cursor: ChatsCursorDto | null = null): TestClient {
    const client = new TestClient(this.connect);
    client.subscribe(cursor);
    return client;
  }

  public openSilentClient(): TestClient {
    return new TestClient(this.connect);
  }

  /** Как при падении: сессии никто не закрывает. */
  public crash(): void {
    this.eraseDeletedChats.stop();
    this.database.close();
  }
}
