import type { Observable } from 'rxjs';

import type {
  AccountMessageDto,
  ChatDto,
  ChatEvent,
  ChatEventDto,
  ChatItemDto,
  ChatsCursorDto,
  ChatsErrorCode,
  RunDto,
} from '@murr/contracts/daemon/chats';

import type { OpenItem, UnansweredForm } from '../../domain/chat-rules.js';

export type ChatStoreEvent = Extract<
  ChatEventDto,
  {
    event:
      | typeof ChatEvent.Snapshot
      | typeof ChatEvent.ChatChanged
      | typeof ChatEvent.ChatDeleted
      | typeof ChatEvent.RunChanged
      | typeof ChatEvent.ItemChanged;
  }
>;

/** У каждого вида записи свои поля, обычный `Omit` оставил бы только общие. */
type WithoutPosition<Item> = Item extends unknown
  ? Omit<Item, 'position'>
  : never;
export type NewChatItem = WithoutPosition<ChatItemDto>;

export type ChatItemsPage = Readonly<{
  items: ChatItemDto[];
  /** Run этих записей и те, что начались между ними. */
  runs: RunDto[];
  hasMore: boolean;
}>;

export type NewChat = Pick<ChatDto, 'id' | 'agentId' | 'title' | 'createdAt'>;

export type PendingMessage = Readonly<{
  message: AccountMessageDto;
  /** Передача началась, но чем закончилась, неизвестно. */
  isSending: boolean;
}>;

/** Ответ на команду, `null` — она выполнена. */
export type CommandAnswer = Readonly<{ rejection: ChatsErrorCode | null }>;

/** Менять данные можно только внутри `write()`. */
export abstract class ChatStore {
  /** Сохранённые изменения, по порядку `seq`. */
  public abstract readonly events: Observable<ChatStoreEvent>;

  /** Сохраняет всё или ничего. Журнал изменений ведёт сам. */
  public abstract write<T>(work: () => T): T;

  public abstract snapshot(): ChatStoreEvent;
  /** `null`, если догнать нельзя и нужен снимок. */
  public abstract eventsSince(cursor: ChatsCursorDto): ChatStoreEvent[] | null;

  public abstract findChat(id: string): ChatDto | null;
  public abstract listWorkingChats(): ChatDto[];
  /** Чату сразу нужен run, без него чата не бывает. */
  public abstract addChat(chat: NewChat): void;
  public abstract saveReadPosition(chatId: string, position: number): void;
  /** Был ли такой чат, в том числе удалённый. */
  public abstract isChatIdUsed(id: string): boolean;

  public abstract findRun(id: string): RunDto | null;
  /** Начинает новый run в конце чата. */
  public abstract addRun(chatId: string): RunDto;
  public abstract saveRun(run: RunDto): void;

  public abstract findItem(id: string): ChatItemDto | null;
  public abstract listItems(
    chatId: string,
    beforePosition: number | null,
  ): ChatItemsPage;
  public abstract listOpenItems(chatId: string): OpenItem[];
  /** Вопросы без ответа. Без `chatId` — во всех чатах. */
  public abstract listPendingForms(chatId?: string): UnansweredForm[];
  /** Записи, с которыми runtime уже имел дело. */
  public abstract hasProgress(runId: string): boolean;
  /** Ставит запись в конец чата. */
  public abstract addItem(item: NewChatItem): void;
  public abstract saveItem(item: ChatItemDto): void;
  /** Бережёт начало длинного ответа от падения daemon. В журнал не попадает. */
  public abstract saveStreamedText(messageId: string, text: string): void;

  /** Сообщения, которые ещё не дошли до runtime. Без `chatId` — во всех чатах. */
  public abstract listPendingMessages(chatId?: string): PendingMessage[];
  public abstract listUndeliveredMessages(runId: string): AccountMessageDto[];
  /** После падения по этой отметке видно, что сообщение могло дойти. */
  public abstract markSending(messageId: string): void;

  public abstract findRuntimeSessionId(chatId: string): string | null;
  public abstract saveRuntimeSessionId(chatId: string, id: string): void;

  public abstract findAnswer(commandId: string): CommandAnswer | null;
  public abstract saveAnswer(commandId: string, answer: CommandAnswer): void;

  public abstract listAgentChatIds(agentId: string): string[];
  public abstract isAgentDeleted(agentId: string): boolean;
  /** Запоминает удаление: запоздалая команда не вернёт чат агента. */
  public abstract deleteAgent(agentId: string): void;
  public abstract deleteAll(): void;
  /** Стирает удалённое с диска, а не только из таблиц. */
  public abstract eraseDeleted(): void;
}
