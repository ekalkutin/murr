import { Injectable, Logger } from '@nestjs/common';
import { map, merge, Observable, Subscription } from 'rxjs';

import {
  ChatCommand,
  chatCommandSchema,
  ChatEvent,
  ChatItemKind,
  CHATS_PROTOCOL_VERSION,
  ChatsErrorCode,
  commandIdSchema,
  protocolVersionSchema,
  type ChatCommandDto,
  type ChatEventDto,
  type LoadItemsDto,
  type MessageChunkDto,
  type SubscribeDto,
} from '@murr/contracts/daemon/chats';

import { AgentSessions } from '../agent-sessions/index.js';
import { ChatStore, MachineMcpServers } from '../ports/index.js';

import {
  ExecuteAgentFilesCommandUseCase,
  isAgentFilesCommand,
  type AgentFilesCommandDto,
} from './execute-agent-files-command.use-case.js';
import { ExecuteChatCommandUseCase } from './execute-chat-command.use-case.js';
import {
  ExecuteMcpCommandUseCase,
  isMcpCommand,
  type McpCommandDto,
} from './execute-mcp-command.use-case.js';
import { StartChatsUseCase } from './start-chats.use-case.js';

type Send = (event: ChatEventDto) => void;

const toChunkEvent = (data: MessageChunkDto): ChatEventDto => ({
  event: ChatEvent.MessageChunk,
  data,
});

/** Обслуживает одно соединение: одну вкладку или одно устройство. */
@Injectable()
export class ConnectClientUseCase {
  private readonly logger = new Logger('Chats');

  constructor(
    private readonly store: ChatStore,
    private readonly sessions: AgentSessions,
    private readonly executeCommand: ExecuteChatCommandUseCase,
    private readonly executeAgentFilesCommand: ExecuteAgentFilesCommandUseCase,
    private readonly executeMcpCommand: ExecuteMcpCommandUseCase,
    private readonly mcpServers: MachineMcpServers,
    private readonly startChats: StartChatsUseCase,
  ) {}

  /**
   * Принимает то, что прислал клиент, ещё не проверенным. Заканчивается, если у
   * команды нет `id`: ответить на неё нельзя, остаётся закрыть соединение.
   */
  public execute(commands: Observable<unknown>): Observable<ChatEventDto> {
    if (!this.startChats.isReady)
      throw new Error('Start chats before accepting clients');
    return new Observable((client) => {
      const send: Send = (event) => client.next(event);
      const changes = new Subscription();
      let isSubscribed = false;

      const receive = (input: unknown): void => {
        const identified = commandIdSchema.safeParse(input);
        if (!identified.success) return client.complete();
        const commandId = identified.data.id;

        const hello = protocolVersionSchema.safeParse(input);
        if (
          hello.data &&
          hello.data.data.protocolVersion !== CHATS_PROTOCOL_VERSION
        )
          return send({
            event: ChatEvent.ProtocolUnsupported,
            data: { commandId, protocolVersion: CHATS_PROTOCOL_VERSION },
          });

        const reject = (code: ChatsErrorCode) =>
          send({ event: ChatEvent.CommandRejected, data: { commandId, code } });
        const { data: command } = chatCommandSchema.safeParse(input);
        if (!command) return reject(ChatsErrorCode.InvalidCommand);

        const isSubscribing = command.command === ChatCommand.Subscribe;
        if (!isSubscribed && !isSubscribing)
          return reject(ChatsErrorCode.NotSubscribed);

        if (isAgentFilesCommand(command))
          return void this.executeAgentFilesCommand.execute(command).then(send);
        if (isMcpCommand(command))
          return void this.executeMcpCommand.execute(command).then(send);

        const rejection = this.answer(command, input, send);
        if (rejection) return reject(rejection);

        if (isSubscribing && !isSubscribed) {
          changes.add(this.watchChanges(send));
          isSubscribed = true;
        }
        if (command.command !== ChatCommand.LoadItems)
          send({ event: ChatEvent.CommandAccepted, data: { commandId } });
      };

      changes.add(
        commands.subscribe({
          next: receive,
          error: (error) => client.error(error),
          complete: () => client.complete(),
        }),
      );
      return changes;
    });
  }

  private answer(
    command: Exclude<ChatCommandDto, AgentFilesCommandDto | McpCommandDto>,
    input: unknown,
    send: Send,
  ): ChatsErrorCode | null {
    try {
      switch (command.command) {
        case ChatCommand.Subscribe:
          this.catchUp(command.data, send);
          return null;
        case ChatCommand.LoadItems:
          return this.loadItems(command.id, command.data, send);
        default:
          return this.executeCommand.execute(command, input);
      }
    } catch (error) {
      this.logger.error(`Could not execute "${command.command}"`, error);
      return ChatsErrorCode.StorageFailed;
    }
  }

  private catchUp({ cursor }: SubscribeDto, send: Send): void {
    const missed = cursor && this.store.eventsSince(cursor);
    for (const event of missed ?? [this.store.snapshot()]) send(event);
    for (const chunk of this.sessions.streamedMessages())
      send(toChunkEvent(chunk));
  }

  private watchChanges(send: Send): Subscription {
    return merge(
      this.store.events,
      this.sessions.chunks.pipe(map(toChunkEvent)),
      this.mcpServers.changes.pipe(
        map((servers): ChatEventDto => ({
          event: ChatEvent.McpServersChanged,
          data: { servers },
        })),
      ),
    ).subscribe(send);
  }

  private loadItems(
    commandId: string,
    { chatId, beforePosition }: LoadItemsDto,
    send: Send,
  ): ChatsErrorCode | null {
    if (!this.store.findChat(chatId)) return ChatsErrorCode.ChatNotFound;

    const { items, runs, hasMore } = this.store.listItems(
      chatId,
      beforePosition,
    );
    const session = this.sessions.find(chatId);
    send({
      event: ChatEvent.ItemsLoaded,
      data: {
        commandId,
        hasMore,
        runs,
        items: items.map((item) =>
          item.kind === ChatItemKind.Message
            ? { ...item, text: session?.streamedText(item.id) ?? item.text }
            : item,
        ),
      },
    });
    return null;
  }
}
