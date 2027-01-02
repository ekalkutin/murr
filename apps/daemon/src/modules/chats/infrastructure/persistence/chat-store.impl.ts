import type { DatabaseSync, SQLInputValue } from 'node:sqlite';

import { Logger } from '@nestjs/common';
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
  ChatsNotSaved,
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

import { deleteBackup } from './backup.js';
import { inTransaction } from './in-transaction.js';
import { toChat, toItem, toItemFields, toRun, type Row } from './rows.js';

const ITEMS_PER_PAGE = 50;
/** Если изменений больше, снимок обойдётся дешевле. */
const CATCH_UP_LIMIT = 1000;
const ERASE_RETRY_MS = 30_000;

/** Слово в слово как в индексах, иначе SQLite их не использует. */
const IS_ACTIVE = "status IN ('running', 'waiting')";
const IS_OPEN = "status IN ('pending', 'running', 'streaming')";

/** Основные коды SQLite, при которых та же запись позже может удаться. */
const BUSY_CODES: ReadonlySet<number> = new Set([5, 6]);
const UNAVAILABLE_CODES: ReadonlySet<number> = new Set([7, 8, 10, 13, 14]);

const Entity = {
  Chat: 'chat',
  DeletedChat: 'deleted-chat',
  Run: 'run',
  Item: 'item',
} as const;
type Entity = (typeof Entity)[keyof typeof Entity];

type Change = Readonly<{ entity: Entity; id: string; chatId: string }>;

const orThrow = <T>(entity: T | null, id: string): T => {
  if (!entity) throw new Error(`${id} is missing in the chats database`);
  return entity;
};

const toStoreError = (error: unknown): unknown => {
  if (!(error instanceof Error) || !('errcode' in error)) return error;
  // В старших битах SQLite уточняет причину.
  const code = Number(error.errcode) & 0xff;
  const isBusy = BUSY_CODES.has(code);
  return isBusy || UNAVAILABLE_CODES.has(code)
    ? new ChatsNotSaved(isBusy, error)
    : error;
};

const affectsChat = (item: NewChatItem | ChatItemDto): boolean => {
  switch (item.kind) {
    case ChatItemKind.Message:
      return item.author === MessageAuthor.Agent
        ? item.status !== MessageStatus.Streaming
        : item.delivery === MessageDelivery.Unknown;
    case ChatItemKind.Approval:
    case ChatItemKind.QuestionForm:
      return true;
    case ChatItemKind.Action:
    case ChatItemKind.SessionLost:
      return false;
  }
};

const now = (): string => new Date().toISOString();

export class ChatStoreImpl extends ChatStore {
  public readonly events = new Subject<ChatStoreEvent>();
  private readonly logger = new Logger('Chats');
  /**
   * Новый при каждом запуске: иначе базу, восстановленную из копии, клиент
   * принял бы за прежнюю и не заметил бы, что часть истории пропала.
   */
  private storeId = crypto.randomUUID();
  /** Что изменила текущая транзакция. */
  private readonly changes = new Map<string, Change>();
  private isEmptied = false;
  private eraseTimer: NodeJS.Timeout | null = null;

  constructor(private readonly database: DatabaseSync) {
    super();
  }

  public write<T>(work: () => T): T {
    this.changes.clear();
    this.isEmptied = false;

    const { result, saved } = this.inTransaction(() => ({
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
        chats: rows.flatMap(({ id }) =>
          this.skipDamaged(String(id), () => this.getChat(String(id))),
        ),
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

    return rows.flatMap((row) => {
      const chatId = String(row.chat_id);
      return this.skipDamaged(chatId, () =>
        this.toEvent(Number(row.seq), {
          entity: row.entity as Entity,
          id: String(row.entity_id),
          chatId,
        }),
      );
    });
  }

  public findChat(id: string): ChatDto | null {
    const row = this.get('SELECT * FROM chat WHERE id = ?', id);
    const latestRun = this.findLatestRun(id);
    if (!row || !latestRun) return null;

    const needsAnswerPosition = this.needsAnswerPosition(id);
    return toChat(row, {
      latestRun,
      unknownMessageId: this.unknownMessageId(latestRun.id),
      latestAgentMessagePosition: this.latestAgentMessagePosition(id),
      needsAnswer: needsAnswerPosition !== null,
      needsAnswerPosition,
    });
  }

  public listUnsettledChatIds(): string[] {
    return this.all(
      `SELECT chat_id FROM run WHERE ${IS_ACTIVE}
       UNION SELECT chat_id FROM item WHERE ${IS_OPEN}`,
    ).map((row) => String(row.chat_id));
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

  public findLatestRun(chatId: string): RunDto | null {
    const row = this.get(
      'SELECT * FROM run WHERE chat_id = ? ORDER BY position DESC LIMIT 1',
      chatId,
    );
    return row ? toRun(row) : null;
  }

  public addRun(
    chatId: string,
    { continuesWork } = { continuesWork: false },
  ): RunDto {
    const id = crypto.randomUUID();
    this.run(
      `INSERT INTO run
         (id, chat_id, position, status, continues_work, started_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      id,
      chatId,
      this.takePosition(chatId),
      RunStatus.Running,
      Number(continuesWork),
      now(),
    );
    this.touchRun(id, chatId);
    return orThrow(this.findRun(id), id);
  }

  public saveRun(run: RunDto): void {
    this.run(
      'UPDATE run SET status = ?, failure_reason = ?, ended_at = ? WHERE id = ?',
      run.status,
      run.status === RunStatus.Failed ? run.failureReason : null,
      run.endedAt,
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
      `SELECT * FROM item WHERE chat_id = ? AND ${IS_OPEN} ORDER BY position`,
      chatId,
    )
      .map(toItem)
      .filter(isOpenItem);
  }

  public listPendingForms(chatId: string): UnansweredForm[] {
    return this.all(
      `SELECT * FROM item WHERE chat_id = ? AND ${IS_OPEN}
         AND kind = ? AND status = ? ORDER BY position`,
      chatId,
      ChatItemKind.QuestionForm,
      QuestionFormStatus.Pending,
    ).map((row) => toItem(row) as UnansweredForm);
  }

  public hasWorkToContinue(runId: string): boolean {
    return !!this.get(
      `SELECT 1 FROM run WHERE id = ? AND continues_work = 1
       UNION ALL SELECT 1 FROM item WHERE run_id = ? AND status NOT IN (?, ?)
       LIMIT 1`,
      runId,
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
         VALUES ($id, $chatId, $runId, $position, $kind, $status,
           $createdAt, $author, $text, $title, $description, $options, $questions)`,
      )
      .run({
        $id: item.id,
        $chatId: item.chatId,
        $runId: item.runId,
        $position: this.takePosition(item.chatId),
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

  public listPendingMessages(chatId: string): PendingMessage[] {
    return this.all(
      `SELECT * FROM item WHERE chat_id = ? AND ${IS_OPEN}
         AND author = ? AND status = ? ORDER BY position`,
      chatId,
      MessageAuthor.Account,
      MessageDelivery.Pending,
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
    this.run(
      'UPDATE chat SET runtime_session_id = ?, needs_digest = 0 WHERE id = ?',
      id,
      chatId,
    );
  }

  public forgetRuntimeSession(chatId: string): void {
    this.run(
      'UPDATE chat SET runtime_session_id = NULL, needs_digest = 1 WHERE id = ?',
      chatId,
    );
  }

  public needsDigest(chatId: string): boolean {
    return !!this.get(
      'SELECT 1 FROM chat WHERE id = ? AND needs_digest = 1',
      chatId,
    );
  }

  public findAnswer(commandId: string): CommandAnswer | null {
    const row = this.get(
      'SELECT hash, rejection FROM command WHERE id = ?',
      commandId,
    );
    return row
      ? {
          hash: String(row.hash),
          rejection: row.rejection as ChatsErrorCode | null,
        }
      : null;
  }

  public saveAnswer(
    commandId: string,
    { hash, rejection }: CommandAnswer,
  ): void {
    this.run(
      'INSERT INTO command (id, hash, rejection, created_at) VALUES (?, ?, ?, ?)',
      commandId,
      hash,
      rejection,
      now(),
    );
  }

  public listAgentChatIds(agentId: string): string[] {
    return this.all('SELECT id FROM chat WHERE agent_id = ?', agentId).map(
      (row) => String(row.id),
    );
  }

  public isAgentDeleted(agentId: string): boolean {
    return !!this.get(
      `SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM machine)
         OR EXISTS (SELECT 1 FROM deleted_agent WHERE id = ?)`,
      agentId,
    );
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
    this.run('DELETE FROM command');
    this.run('DELETE FROM machine');
    this.changes.clear();
    this.isEmptied = true;
  }

  public eraseDeleted(): void {
    if (this.eraseTimer) clearTimeout(this.eraseTimer);
    this.eraseTimer = null;
    if (!this.database.isOpen) return;

    if (!this.get('PRAGMA wal_checkpoint(TRUNCATE)')?.busy) return;
    this.eraseTimer = setTimeout(() => this.eraseDeleted(), ERASE_RETRY_MS);
    this.eraseTimer.unref();
  }

  public deleteBackup(): void {
    const path = this.database.location();
    if (path) deleteBackup(path);
  }

  private inTransaction<T>(work: () => T): T {
    try {
      return inTransaction(this.database, work);
    } catch (error) {
      throw toStoreError(error);
    }
  }

  /** Один испорченный чат не должен закрывать остальные. */
  private skipDamaged<T>(chatId: string, read: () => T): T[] {
    try {
      return [read()];
    } catch (error) {
      this.logger.error(`Chat ${chatId} is damaged, skipping it`, error);
      return [];
    }
  }

  private takePosition(chatId: string): number {
    const row = this.get(
      `UPDATE chat SET next_position = next_position + 1 WHERE id = ?
       RETURNING next_position - 1 AS position`,
      chatId,
    );
    return Number(orThrow(row ?? null, chatId).position);
  }

  private getChat(id: string): ChatDto {
    return orThrow(this.findChat(id), id);
  }

  /** Сообщение после незаконченного ещё не считается, иначе то потерялось бы. */
  private latestAgentMessagePosition(chatId: string): number {
    const row = this.database
      .prepare(
        `SELECT max(position) AS position FROM item
         WHERE chat_id = $chatId AND author = 'agent' AND position < (
           SELECT coalesce(min(position), $end) FROM item
           WHERE chat_id = $chatId AND ${IS_OPEN} AND status = $streaming
         )`,
      )
      .get({
        $chatId: chatId,
        $streaming: MessageStatus.Streaming,
        $end: Number.MAX_SAFE_INTEGER,
      });
    return Number(row?.position ?? 0);
  }

  private needsAnswerPosition(chatId: string): number | null {
    const row = this.get(
      `SELECT min(position) AS position FROM item
       WHERE chat_id = ? AND ${IS_OPEN}
         AND kind IN (?, ?) AND status = 'pending'`,
      chatId,
      ChatItemKind.Approval,
      ChatItemKind.QuestionForm,
    );
    return (row?.position ?? null) as number | null;
  }

  private unknownMessageId(runId: string): string | null {
    const row = this.get(
      "SELECT id FROM item WHERE run_id = ? AND status = 'unknown'",
      runId,
    );
    return (row?.id ?? null) as string | null;
  }

  /**
   * От законченных сообщений агента, одобрений, вопросов и неизвестной доставки
   * зависят отметки чата.
   */
  private touchItem(item: NewChatItem | ChatItemDto): void {
    const { id, chatId } = item;
    if (affectsChat(item)) this.touch(Entity.Chat, chatId, chatId);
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
