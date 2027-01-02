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

import type { AgentSession } from './agent-runtime.js';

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

export type ChatHistory = Readonly<{
  /** Последние записи, а также первая и последняя просьба пользователя. */
  items: ChatItemDto[];
  isComplete: boolean;
}>;

export type NewChat = Pick<ChatDto, 'id' | 'agentId' | 'title' | 'createdAt'>;

export type PendingMessage = Readonly<{
  message: AccountMessageDto;
  /** Передача началась, но чем закончилась, неизвестно. */
  isSending: boolean;
}>;

export type CommandAnswer = Readonly<{
  /** По нему видно, что под тем же id пришла другая команда. */
  hash: string;
  /** `null` — команда выполнена. */
  rejection: ChatsErrorCode | null;
}>;

export type SavedSession = Pick<
  AgentSession,
  'id' | 'instructionsHash' | 'memoryHash'
>;

/** Менять данные можно только внутри `write()`. */
export abstract class ChatStore {
  /** Сохранённые изменения, по порядку `seq`. */
  public abstract readonly events: Observable<ChatStoreEvent>;

  /**
   * Сохраняет всё или ничего. Журнал изменений ведёт сам. Бросает
   * `ChatsNotSaved`, если записать сейчас нельзя.
   */
  public abstract write<T>(work: () => T): T;

  public abstract snapshot(): ChatStoreEvent;
  /** `null`, если догнать нельзя и нужен снимок. */
  public abstract eventsSince(cursor: ChatsCursorDto): ChatStoreEvent[] | null;

  public abstract hasChat(id: string): boolean;
  public abstract findChat(id: string): ChatDto | null;
  /** Чаты, в которых остались незаконченные run, записи или передача. */
  public abstract listUnsettledChatIds(): string[];
  /** Чату сразу нужен run, без него чата не бывает. */
  public abstract addChat(chat: NewChat): void;
  public abstract saveReadPosition(chatId: string, position: number): void;
  public abstract archiveChat(chatId: string): void;
  /** Новый run и новая запись возвращают чат из архива и без этого. */
  public abstract restoreChat(chatId: string): void;
  /** Был ли такой чат, в том числе удалённый. */
  public abstract isChatIdUsed(id: string): boolean;

  public abstract findRun(id: string): RunDto | null;
  public abstract findLatestRun(chatId: string): RunDto | null;
  /** Начинает новый run в конце чата. */
  public abstract addRun(
    chatId: string,
    options?: Readonly<{ continuesWork: boolean }>,
  ): RunDto;
  public abstract saveRun(run: RunDto): void;

  public abstract findItem(id: string): ChatItemDto | null;
  public abstract listItems(
    chatId: string,
    beforePosition: number | null,
  ): ChatItemsPage;
  public abstract listOpenItems(chatId: string): OpenItem[];
  public abstract listPendingForms(chatId: string): UnansweredForm[];
  /** Агент уже что-то делал в этом run, или run сам продолжает такую работу. */
  public abstract hasWorkToContinue(runId: string): boolean;
  /**
   * Агент что-то делал в run этого сообщения ещё до него, или run сам продолжает
   * такую работу.
   */
  public abstract hasWorkBefore(message: AccountMessageDto): boolean;
  public abstract hasAgentItems(chatId: string): boolean;
  /** Записи для выдержки из чата. */
  public abstract listHistory(chatId: string): ChatHistory;
  /** Ставит запись в конец чата. */
  public abstract addItem(item: NewChatItem): void;
  public abstract saveItem(item: ChatItemDto): void;
  /** Бережёт начало длинного ответа от падения daemon. В журнал не попадает. */
  public abstract saveStreamedText(messageId: string, text: string): void;

  /** Сообщения, которые ещё не дошли до runtime. */
  public abstract listPendingMessages(chatId: string): PendingMessage[];
  public abstract listUndeliveredMessages(runId: string): AccountMessageDto[];
  /** После падения по этой отметке видно, что сообщение могло дойти. */
  public abstract markSending(messageId: string): void;

  public abstract findRuntimeSession(chatId: string): SavedSession | null;
  public abstract saveRuntimeSession(
    chatId: string,
    session: SavedSession,
  ): void;
  /** Runtime потерял сессию: новой понадобится выдержка из чата. */
  public abstract forgetRuntimeSession(chatId: string): void;
  /** До тех пор, пока не сохранили id новой сессии. */
  public abstract needsDigest(chatId: string): boolean;

  public abstract findAnswer(commandId: string): CommandAnswer | null;
  public abstract saveAnswer(commandId: string, answer: CommandAnswer): void;

  public abstract listAgentChatIds(agentId: string): string[];
  public abstract isAgentDeleted(agentId: string): boolean;
  /** Удалённые чаты агента, которые ещё лежат на диске. */
  public abstract hasUnerasedChats(agentId: string): boolean;
  /** Запоминает удаление: запоздалая команда не вернёт чат агента. */
  public abstract deleteAgent(agentId: string): void;
  /** Забывает удаление агента, чаты которого уже стёрты. */
  public abstract restoreAgent(agentId: string): void;
  /**
   * Удалённых чатов для всех остальных методов уже нет. Этот стирает небольшую
   * часть и возвращает, есть ли что стирать ещё. Вызывайте вне `write()`.
   * Повреждённый чат может остаться, см. `hasUnerasedChats()`.
   */
  public abstract eraseDeleted(): boolean;
  /**
   * Убирает стёртое и из файла последних изменений. Возвращает `false`, если
   * базу сейчас читает другая программа.
   */
  public abstract truncateLog(): boolean;
  /** Копию, которую сделали перед миграцией. */
  public abstract deleteBackup(): void;
  public abstract close(): void;
}
