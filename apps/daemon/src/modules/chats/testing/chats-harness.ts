import { Subject } from 'rxjs';
import { vi } from 'vitest';

import {
  ChatCommand,
  ChatEvent,
  chatEventSchema,
  CHATS_PROTOCOL_VERSION,
  type ChatCommandDto,
  type ChatEventDto,
  type ChatsCursorDto,
  type McpServerDto,
  type ReceivedChatItemDto,
} from '@murr/contracts/daemon/chats';

import { openChats, type OpenChats } from '../application/open-chats.js';
import type {
  AgentMemory,
  AgentSkills,
  MachineMcpServers,
} from '../application/ports/index.js';
import type { ConnectClientUseCase } from '../application/use-cases/index.js';
import { ChatStoreImpl } from '../infrastructure/persistence/chat-store.impl.js';
import { openDatabase } from '../infrastructure/persistence/open-database.js';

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
  public readonly memory = {
    list: vi.fn<AgentMemory['list']>(),
    load: vi.fn<AgentMemory['load']>(),
    save: vi.fn<AgentMemory['save']>(),
  };
  public readonly skills = {
    list: vi.fn<AgentSkills['list']>(),
    find: vi.fn<AgentSkills['find']>(),
    preview: vi.fn<AgentSkills['preview']>(),
    readFile: vi.fn<AgentSkills['readFile']>(),
    install: vi.fn<AgentSkills['install']>(),
    remove: vi.fn<AgentSkills['remove']>(),
  };
  public readonly mcpServers = {
    changes: new Subject<McpServerDto[]>(),
    list: vi.fn<MachineMcpServers['list']>(),
    save: vi.fn<MachineMcpServers['save']>(),
    remove: vi.fn<MachineMcpServers['remove']>(),
    check: vi.fn<MachineMcpServers['check']>(),
    startSignIn: vi.fn<MachineMcpServers['startSignIn']>(),
    finishSignIn: vi.fn<MachineMcpServers['finishSignIn']>(),
    signOut: vi.fn<MachineMcpServers['signOut']>(),
  };
  public readonly chats: OpenChats;
  /** Без сбоев записи всё готово сразу, ждать не нужно. */
  public readonly started: Promise<void>;

  constructor(path: string) {
    const database = openDatabase({
      path,
      machineId: MACHINE_ID,
      lock: { isAcquired: true },
    });
    this.chats = openChats(
      new ChatStoreImpl(database),
      this.runtime,
      this.memory,
      this.skills,
      this.mcpServers,
    );
    this.started = this.startChats.execute();
  }

  public get store() {
    return this.chats.store;
  }

  public get startChats() {
    return this.chats.startChats;
  }

  public get deleteAgentChats() {
    return this.chats.deleteAgentChats;
  }

  public get shutDownChats() {
    return this.chats.shutDownChats;
  }

  public openClient(cursor: ChatsCursorDto | null = null): TestClient {
    const client = new TestClient(this.chats.connectClient);
    client.subscribe(cursor);
    return client;
  }

  public openSilentClient(): TestClient {
    return new TestClient(this.chats.connectClient);
  }

  /** Как при падении: сессии никто не закрывает. */
  public crash(): void {
    this.chats.eraseDeletedChats.stop();
    this.store.close();
  }
}
