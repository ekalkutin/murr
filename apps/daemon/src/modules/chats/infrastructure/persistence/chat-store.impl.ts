import type { DatabaseSync, SQLInputValue } from 'node:sqlite';

import { Subject } from 'rxjs';

import {
  ChatEvent,
  ChatItemKind,
  MessageAuthor,
  MessageDelivery,
  MessageStatus,
  QuestionFormStatus,
  RunStatus,
  type AccountMessageDto,
  type ChatDto,
  type ChatItemDto,
  type ChatsCursorDto,
  type ChatsErrorCode,
  type RunDto,
} from '@murr/contracts/daemon/chats';

import {
  ChatStore,
  type ChatItemsPage,
  type ChatStoreEvent,
  type CommandAnswer,
  type NewChat,
  type NewChatItem,
  type PendingMessage,
} from '../../application/ports/index.js';
import {
  isOpenItem,
  type OpenItem,
  type UnansweredForm,
} from '../../domain/chat-rules.js';

import { inTransaction } from './in-transaction.js';
import { toChat, toItem, toItemFields, toRun, type Row } from './rows.js';

const ITEMS_PER_PAGE = 50;
/** Если изменений больше, снимок обойдётся дешевле. */
const CATCH_UP_LIMIT = 1000;

const Entity = {
  Chat: 'chat',
  DeletedChat: 'deleted-chat',
  Run: 'run',
  Item: 'item',
} as const;
type Entity = (typeof Entity)[keyof typeof Entity];

type Change = Readonly<{ entity: Entity; id: string; chatId: string }>;

/** Run и записи одного чата нумеруются вместе. */
const NEXT_POSITION = `(
  SELECT coalesce(max(position) + 1, 0) FROM (
    SELECT position FROM run WHERE chat_id = $chatId
    UNION ALL SELECT position FROM item WHERE chat_id = $chatId
  )
)`;

const orThrow = <T>(entity: T | null, id: string): T => {
  if (!entity) throw new Error(`${id} is missing in the chats database`);
  return entity;
};

const now = (): string => new Date().toISOString();

export class ChatStoreImpl extends ChatStore {
  public readonly events = new Subject<ChatStoreEvent>();
  /**
   * Новый при каждом запуске: иначе базу, восстановленную из копии, клиент
   * принял бы за прежнюю и не заметил бы, что часть истории пропала.
   */
  private storeId = crypto.randomUUID();
  /** Что изменила текущая транзакция. */
  private readonly changes = new Map<string, Change>();
  private isEmptied = false;

  constructor(private readonly database: DatabaseSync) {
    super();
  }

  public write<T>(work: () => T): T {
    this.changes.clear();
    this.isEmptied = false;

    const { result, saved } = inTransaction(this.database, () => ({
      result: work(),
      saved: [...this.changes.values()].map((change) => this.record(change)),
    }));
    if (this.isEmptied) {
      this.storeId = crypto.randomUUID();
      this.events.next(this.snapshot());
    }
    for (const event of saved) this.events.next(event);
    return result;
  }

  public snapshot(): ChatStoreEvent {
    const rows = this.all('SELECT id FROM chat ORDER BY updated_at DESC');
    return {
      event: ChatEvent.Snapshot,
      data: {
        cursor: { storeId: this.storeId, seq: this.latestSeq() },
        chats: rows.map(({ id }) => this.getChat(String(id))),
      },
    };
  }

  public eventsSince({
    storeId,
    seq,
  }: ChatsCursorDto): ChatStoreEvent[] | null {
    if (storeId !== this.storeId || seq > this.latestSeq()) return null;

    const rows = this.all(
      'SELECT * FROM change WHERE seq > ? ORDER BY seq LIMIT ?',
      seq,
      CATCH_UP_LIMIT + 1,
    );
    if (rows.length > CATCH_UP_LIMIT) return null;

    return rows.map((row) =>
      this.toEvent(Number(row.seq), {
        entity: row.entity as Entity,
        id: String(row.entity_id),
        chatId: String(row.chat_id),
      }),
    );
  }

  public findChat(id: string): ChatDto | null {
    const row = this.get('SELECT * FROM chat WHERE id = ?', id);
    const run = this.get(
      'SELECT * FROM run WHERE chat_id = ? ORDER BY position DESC LIMIT 1',
      id,
    );
    if (!row || !run) return null;

    const needsAnswerPosition = this.needsAnswerPosition(id);
    return toChat(row, {
      latestRun: toRun(run),
      latestAgentMessagePosition: this.latestAgentMessagePosition(id),
      needsAnswer: needsAnswerPosition !== null,
      needsAnswerPosition,
    });
  }

  public listWorkingChats(): ChatDto[] {
    return this.all(
      'SELECT DISTINCT chat_id FROM run WHERE status IN (?, ?)',
      RunStatus.Running,
      RunStatus.Waiting,
    ).map((row) => this.getChat(String(row.chat_id)));
  }

  public addChat({ id, agentId, title, createdAt }: NewChat): void {
    this.run(
      `INSERT INTO chat (id, agent_id, title, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?)`,
      id,
      agentId,
      title,
      createdAt,
      createdAt,
    );
    this.touch(Entity.Chat, id, id);
  }

  public saveReadPosition(chatId: string, position: number): void {
    this.run(
      'UPDATE chat SET read_position = ? WHERE id = ?',
      position,
      chatId,
    );
    this.touch(Entity.Chat, chatId, chatId);
  }

  public isChatIdUsed(id: string): boolean {
    return !!this.get('SELECT 1 FROM change WHERE entity_id = ?', id);
  }

  public findRun(id: string): RunDto | null {
    const row = this.get('SELECT * FROM run WHERE id = ?', id);
    return row ? toRun(row) : null;
  }

  public addRun(chatId: string): RunDto {
    const id = crypto.randomUUID();
    this.database
      .prepare(
        `INSERT INTO run (id, chat_id, position, status)
         VALUES ($id, $chatId, ${NEXT_POSITION}, $status)`,
      )
      .run({ $id: id, $chatId: chatId, $status: RunStatus.Running });
    this.touchRun(id, chatId);
    return orThrow(this.findRun(id), id);
  }

  public saveRun(run: RunDto): void {
    this.run(
      'UPDATE run SET status = ?, failure_reason = ? WHERE id = ?',
      run.status,
      run.status === RunStatus.Failed ? run.failureReason : null,
      run.id,
    );
    this.touchRun(run.id, run.chatId);
  }

  public findItem(id: string): ChatItemDto | null {
    const row = this.get('SELECT * FROM item WHERE id = ?', id);
    return row ? toItem(row) : null;
  }

  public listItems(
    chatId: string,
    beforePosition: number | null,
  ): ChatItemsPage {
    const end = beforePosition ?? Number.MAX_SAFE_INTEGER;
    const rows = this.all(
      `SELECT * FROM item WHERE chat_id = ? AND position < ?
       ORDER BY position DESC LIMIT ?`,
      chatId,
      end,
      ITEMS_PER_PAGE + 1,
    );
    const hasMore = rows.length > ITEMS_PER_PAGE;
    const items = rows.slice(0, ITEMS_PER_PAGE).toReversed().map(toItem);
    const start = hasMore ? (items[0]?.position ?? 0) : 0;

    // Run может начаться и после записи: недоставленное сообщение переходит в новый.
    const runs = this.all(
      `SELECT * FROM run WHERE chat_id = ? AND (
         (position >= ? AND position < ?) OR id IN (
           SELECT run_id FROM item
           WHERE chat_id = ? AND position >= ? AND position < ?
         )
       ) ORDER BY position`,
      chatId,
      start,
      end,
      chatId,
      start,
      end,
    );
    return { items, runs: runs.map(toRun), hasMore };
  }

  public listOpenItems(chatId: string): OpenItem[] {
    return this.all(
      `SELECT * FROM item WHERE chat_id = ?
         AND status IN ('streaming', 'pending', 'running') ORDER BY position`,
      chatId,
    )
      .map(toItem)
      .filter(isOpenItem);
  }

  public listPendingForms(chatId?: string): UnansweredForm[] {
    return this.all(
      `SELECT * FROM item WHERE kind = ? AND status = ?
         AND chat_id = coalesce(?, chat_id) ORDER BY chat_id, position`,
      ChatItemKind.QuestionForm,
      QuestionFormStatus.Pending,
      chatId ?? null,
    ).map((row) => toItem(row) as UnansweredForm);
  }

  public hasProgress(runId: string): boolean {
    return !!this.get(
      'SELECT 1 FROM item WHERE run_id = ? AND status NOT IN (?, ?)',
      runId,
      MessageDelivery.Undelivered,
      MessageDelivery.Pending,
    );
  }

  public addItem(item: NewChatItem): void {
    const fields = toItemFields(item);
    this.database
      .prepare(
        `INSERT INTO item (id, chat_id, run_id, position, kind, status,
           created_at, author, text, title, description, options, questions)
         VALUES ($id, $chatId, $runId, ${NEXT_POSITION}, $kind, $status,
           $createdAt, $author, $text, $title, $description, $options, $questions)`,
      )
      .run({
        $id: item.id,
        $chatId: item.chatId,
        $runId: item.runId,
        $kind: item.kind,
        $status: fields.status,
        $createdAt: item.createdAt,
        $author: fields.author,
        $text: fields.text,
        $title: fields.title,
        $description: fields.description,
        $options: fields.options,
        $questions: fields.questions,
      });
    this.touchItem(item);
  }

  public saveItem(item: ChatItemDto): void {
    const { status, text, title, selectedOptionId, answers } =
      toItemFields(item);
    this.run(
      `UPDATE item SET run_id = ?, status = ?, is_sending = 0, text = ?,
         title = ?, selected_option_id = ?, answers = ?
       WHERE id = ?`,
      item.runId,
      status,
      text,
      title,
      selectedOptionId,
      answers,
      item.id,
    );
    this.touchItem(item);
  }

  public saveStreamedText(messageId: string, text: string): void {
    this.run('UPDATE item SET text = ? WHERE id = ?', text, messageId);
  }

  public listPendingMessages(chatId?: string): PendingMessage[] {
    return this.all(
      `SELECT * FROM item WHERE author = ? AND status = ?
         AND chat_id = coalesce(?, chat_id) ORDER BY chat_id, position`,
      MessageAuthor.Account,
      MessageDelivery.Pending,
      chatId ?? null,
    ).map((row) => ({
      message: toItem(row) as AccountMessageDto,
      isSending: row.is_sending === 1,
    }));
  }

  public listUndeliveredMessages(runId: string): AccountMessageDto[] {
    return this.all(
      `SELECT * FROM item WHERE run_id = ? AND kind = ? AND status = ?
       ORDER BY position`,
      runId,
      ChatItemKind.Message,
      MessageDelivery.Undelivered,
    ).map((row) => toItem(row) as AccountMessageDto);
  }

  public markSending(messageId: string): void {
    this.run('UPDATE item SET is_sending = 1 WHERE id = ?', messageId);
  }

  public findRuntimeSessionId(chatId: string): string | null {
    const row = this.get(
      'SELECT runtime_session_id FROM chat WHERE id = ?',
      chatId,
    );
    return (row?.runtime_session_id ?? null) as string | null;
  }

  public saveRuntimeSessionId(chatId: string, id: string): void {
    this.run('UPDATE chat SET runtime_session_id = ? WHERE id = ?', id, chatId);
  }

  public findAnswer(commandId: string): CommandAnswer | null {
    const row = this.get(
      'SELECT rejection FROM command WHERE id = ?',
      commandId,
    );
    return row ? { rejection: row.rejection as ChatsErrorCode | null } : null;
  }

  public saveAnswer(commandId: string, { rejection }: CommandAnswer): void {
    this.run(
      'INSERT INTO command (id, rejection) VALUES (?, ?)',
      commandId,
      rejection,
    );
  }

  public listAgentChatIds(agentId: string): string[] {
    return this.all('SELECT id FROM chat WHERE agent_id = ?', agentId).map(
      (row) => String(row.id),
    );
  }

  public isAgentDeleted(agentId: string): boolean {
    return !!this.get('SELECT 1 FROM deleted_agent WHERE id = ?', agentId);
  }

  public deleteAgent(agentId: string): void {
    this.run('INSERT OR IGNORE INTO deleted_agent (id) VALUES (?)', agentId);
    for (const chatId of this.listAgentChatIds(agentId)) {
      this.run('DELETE FROM chat WHERE id = ?', chatId);
      this.run('DELETE FROM change WHERE chat_id = ?', chatId);
      this.touch(Entity.DeletedChat, chatId, chatId);
    }
  }

  public deleteAll(): void {
    this.run('DELETE FROM chat');
    this.run('DELETE FROM change');
    this.changes.clear();
    this.isEmptied = true;
  }

  public eraseDeleted(): void {
    this.database.exec('PRAGMA wal_checkpoint(TRUNCATE)');
  }

  private getChat(id: string): ChatDto {
    return orThrow(this.findChat(id), id);
  }

  /** Сообщение после незаконченного ещё не считается, иначе то потерялось бы. */
  private latestAgentMessagePosition(chatId: string): number {
    const row = this.database
      .prepare(
        `SELECT max(position) AS position FROM item
         WHERE chat_id = $chatId AND author = $agent AND position < (
           SELECT coalesce(min(position), $end) FROM item
           WHERE chat_id = $chatId AND author = $agent AND status = $streaming
         )`,
      )
      .get({
        $chatId: chatId,
        $agent: MessageAuthor.Agent,
        $streaming: MessageStatus.Streaming,
        $end: Number.MAX_SAFE_INTEGER,
      });
    return Number(row?.position ?? 0);
  }

  private needsAnswerPosition(chatId: string): number | null {
    const row = this.get(
      `SELECT min(position) AS position FROM item
       WHERE chat_id = ? AND kind IN (?, ?) AND status = 'pending'`,
      chatId,
      ChatItemKind.Approval,
      ChatItemKind.QuestionForm,
    );
    return (row?.position ?? null) as number | null;
  }

  /** От законченных сообщений агента, одобрений и вопросов зависят отметки чата. */
  private touchItem(item: NewChatItem | ChatItemDto): void {
    const { kind, id, chatId } = item;
    const affectsChat =
      kind === ChatItemKind.Message
        ? item.author === MessageAuthor.Agent &&
          item.status !== MessageStatus.Streaming
        : kind !== ChatItemKind.Action;
    if (affectsChat) this.touch(Entity.Chat, chatId, chatId);
    this.touch(Entity.Item, id, chatId);
  }

  private touch(entity: Entity, id: string, chatId: string): void {
    this.changes.set(id, { entity, id, chatId });
  }

  /** Последний run — часть чата, поэтому меняется и он. */
  private touchRun(id: string, chatId: string): void {
    this.run('UPDATE chat SET updated_at = ? WHERE id = ?', now(), chatId);
    this.touch(Entity.Chat, chatId, chatId);
    this.touch(Entity.Run, id, chatId);
  }

  private record(change: Change): ChatStoreEvent {
    this.run(
      'INSERT OR REPLACE INTO change (entity, entity_id, chat_id) VALUES (?, ?, ?)',
      change.entity,
      change.id,
      change.chatId,
    );
    return this.toEvent(this.latestSeq(), change);
  }

  private toEvent(seq: number, { entity, id }: Change): ChatStoreEvent {
    switch (entity) {
      case Entity.Chat:
        return {
          event: ChatEvent.ChatChanged,
          data: { seq, chat: this.getChat(id) },
        };
      case Entity.DeletedChat:
        return { event: ChatEvent.ChatDeleted, data: { seq, chatId: id } };
      case Entity.Run:
        return {
          event: ChatEvent.RunChanged,
          data: { seq, run: orThrow(this.findRun(id), id) },
        };
      case Entity.Item:
        return {
          event: ChatEvent.ItemChanged,
          data: { seq, item: orThrow(this.findItem(id), id) },
        };
    }
  }

  /** Номера удалённых строк SQLite помнит в `sqlite_sequence`. */
  private latestSeq(): number {
    const row = this.get(
      "SELECT seq FROM sqlite_sequence WHERE name = 'change'",
    );
    return Number(row?.seq ?? 0);
  }

  private get(sql: string, ...values: SQLInputValue[]): Row | undefined {
    return this.database.prepare(sql).get(...values);
  }

  private all(sql: string, ...values: SQLInputValue[]): Row[] {
    return this.database.prepare(sql).all(...values);
  }

  private run(sql: string, ...values: SQLInputValue[]): void {
    this.database.prepare(sql).run(...values);
  }
}
