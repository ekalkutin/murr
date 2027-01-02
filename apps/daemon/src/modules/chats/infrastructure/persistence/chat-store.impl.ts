import type { DatabaseSync, SQLInputValue, StatementSync } from 'node:sqlite';

import { Logger } from '@nestjs/common';
import { Subject } from 'rxjs';

import {
  ChatEvent,
  ChatItemKind,
  mainChatIdOf,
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
  type LatestMessageDto,
  type RunDto,
} from '@murr/contracts/daemon/chats';

import {
  ChatsNotSaved,
  ChatStore,
  type ChatHistory,
  type ChatItemsPage,
  type ChatStoreEvent,
  type CommandAnswer,
  type NewChat,
  type NewChatItem,
  type PendingMessage,
  type SavedSession,
} from '../../application/ports/index.js';
import {
  isOpenItem,
  type OpenItem,
  type UnansweredForm,
} from '../../domain/chat-rules.js';

import { removeBackup, watchReplacement } from './database-files.js';
import { DeletedChatsEraser } from './erase-deleted.js';
import { inTransaction } from './in-transaction.js';
import { toChat, toItem, toItemFields, toRun, type Row } from './rows.js';
import { isBusy, isUnavailable } from './sqlite-errors.js';

const ITEMS_PER_PAGE = 50;
/** Если изменений больше, снимок обойдётся дешевле. */
const CATCH_UP_LIMIT = 1000;
const HISTORY_ITEMS = 200;
const HISTORY_ACTIONS = 100;
const PREVIEW_LENGTH = 200;
/** Дольше очистка за раз не занимает, не считая записи на диск. */
const ERASE_TIME_MS = 8;

/** Слово в слово как в индексах, иначе SQLite их не использует. */
const IS_ACTIVE = "status IN ('running', 'waiting')";
const IS_OPEN = "status IN ('pending', 'running', 'streaming')";
/** Записи и run удалённого чата ещё могут лежать в базе. */
const IS_VISIBLE =
  'EXISTS (SELECT 1 FROM chat WHERE chat.id = chat_id AND is_deleted = 0)';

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

const withStoreErrors = <T>(work: () => T): T => {
  try {
    return work();
  } catch (error) {
    if (isBusy(error) || isUnavailable(error))
      throw new ChatsNotSaved(isBusy(error), error as Error);
    throw error;
  }
};

const affectsChat = (item: NewChatItem | ChatItemDto): boolean => {
  switch (item.kind) {
    case ChatItemKind.Message:
      return item.author === MessageAuthor.Agent
        ? item.status !== MessageStatus.Streaming
        : true;
    case ChatItemKind.Approval:
    case ChatItemKind.QuestionForm:
      return true;
    case ChatItemKind.Action:
    case ChatItemKind.SessionLost:
    case ChatItemKind.WorkStopped:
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
  private readonly storeId = crypto.randomUUID();
  /** Что изменила текущая транзакция. */
  private readonly changes = new Map<string, Change>();
  private readonly eraser: DeletedChatsEraser;
  private readonly removeReplacedLog: () => void;
  private readonly statements = new Map<string, StatementSync>();

  constructor(private readonly database: DatabaseSync) {
    super();
    this.eraser = new DeletedChatsEraser(database);
    const file = database.location();
    this.removeReplacedLog = file ? watchReplacement(file) : () => {};
  }

  public write<T>(work: () => T): T {
    this.changes.clear();

    const { result, saved } = this.inTransaction(() => ({
      result: work(),
      saved: [...this.changes.values()].map((change) => this.record(change)),
    }));
    for (const event of saved) this.events.next(event);
    return result;
  }

  public snapshot(): ChatStoreEvent {
    const rows = this.all(
      'SELECT id FROM chat WHERE is_deleted = 0 ORDER BY updated_at DESC',
    );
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
      const isErased =
        row.entity !== Entity.DeletedChat && this.isChatDeleted(chatId);
      if (isErased) return [];
      return this.skipDamaged(chatId, () =>
        this.toEvent(Number(row.seq), {
          entity: row.entity as Entity,
          id: String(row.entity_id),
          chatId,
        }),
      );
    });
  }

  public hasChat(id: string): boolean {
    return !!this.get('SELECT 1 FROM chat WHERE id = ? AND is_deleted = 0', id);
  }

  public findChat(id: string): ChatDto | null {
    const row = this.get(
      'SELECT * FROM chat WHERE id = ? AND is_deleted = 0',
      id,
    );
    const latestRun = this.findLatestRun(id);
    if (!row || !latestRun) return null;

    const needsAnswerPosition = this.needsAnswerPosition(id);
    return toChat(row, {
      latestRun,
      latestMessage: this.latestMessage(id),
      unknownMessageId: this.unknownMessageId(latestRun.id),
      latestAgentMessagePosition: this.latestAgentMessagePosition(id),
      needsAnswer: needsAnswerPosition !== null,
      needsAnswerPosition,
    });
  }

  public listUnsettledChatIds(): string[] {
    return this.all(
      `SELECT chat_id FROM run WHERE ${IS_ACTIVE} AND ${IS_VISIBLE}
       UNION SELECT chat_id FROM item WHERE ${IS_OPEN} AND ${IS_VISIBLE}`,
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

  public archiveChat(chatId: string): void {
    const archived = this.get(
      `UPDATE chat SET archived_at = ? WHERE id = ? AND archived_at IS NULL
       RETURNING id`,
      now(),
      chatId,
    );
    if (archived) this.touch(Entity.Chat, chatId, chatId);
  }

  public restoreChat(chatId: string): void {
    const restored = this.get(
      `UPDATE chat SET archived_at = NULL
       WHERE id = ? AND archived_at IS NOT NULL RETURNING id`,
      chatId,
    );
    if (restored) this.touch(Entity.Chat, chatId, chatId);
  }

  public isChatIdUsed(id: string): boolean {
    return !!this.get(
      `SELECT 1 FROM change WHERE entity_id = ?
       UNION ALL SELECT 1 FROM chat WHERE id = ?`,
      id,
      id,
    );
  }

  public findRun(id: string): RunDto | null {
    const row = this.get(
      `SELECT * FROM run WHERE id = ? AND ${IS_VISIBLE}`,
      id,
    );
    return row ? toRun(row) : null;
  }

  public findLatestRun(chatId: string): RunDto | null {
    const row = this.get(
      `SELECT * FROM run WHERE chat_id = ? AND ${IS_VISIBLE}
       ORDER BY position DESC LIMIT 1`,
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
      `UPDATE run SET status = ?, failure_reason = ?, failure_code = ?,
         ended_at = ? WHERE id = ?`,
      run.status,
      run.status === RunStatus.Failed ? run.failureReason : null,
      (run.status === RunStatus.Failed && run.failureCode) || null,
      run.endedAt,
      run.id,
    );
    this.touchRun(run.id, run.chatId);
  }

  public findItem(id: string): ChatItemDto | null {
    const row = this.get(
      `SELECT * FROM item WHERE id = ? AND ${IS_VISIBLE}`,
      id,
    );
    return row ? toItem(row) : null;
  }

  public listItems(
    chatId: string,
    beforePosition: number | null,
  ): ChatItemsPage {
    const end = beforePosition ?? Number.MAX_SAFE_INTEGER;
    const rows = this.all(
      `SELECT * FROM item WHERE chat_id = ? AND position < ? AND ${IS_VISIBLE}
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
      `SELECT * FROM run WHERE chat_id = ? AND ${IS_VISIBLE} AND (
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
      `SELECT * FROM item WHERE chat_id = ? AND ${IS_OPEN} AND ${IS_VISIBLE}
       ORDER BY position`,
      chatId,
    )
      .map(toItem)
      .filter(isOpenItem);
  }

  public listPendingForms(chatId: string): UnansweredForm[] {
    return this.all(
      `SELECT * FROM item WHERE chat_id = ? AND ${IS_OPEN} AND ${IS_VISIBLE}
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

  public hasWorkBefore({ id, runId, position }: AccountMessageDto): boolean {
    return !!this.get(
      `SELECT 1 FROM run WHERE id = ? AND continues_work = 1
       UNION ALL SELECT 1 FROM item WHERE run_id = ? AND id <> ?
         AND status NOT IN (?, ?, ?) AND (author = ? OR position < ?)
       LIMIT 1`,
      runId,
      runId,
      id,
      MessageDelivery.Undelivered,
      MessageDelivery.Pending,
      MessageDelivery.Unknown,
      // Сообщение могли перенести в run, который начался позже него.
      MessageAuthor.Account,
      position,
    );
  }

  public hasAgentItems(chatId: string): boolean {
    return !!this.get(
      `SELECT 1 FROM item WHERE chat_id = ? AND ${IS_VISIBLE}
         AND author IS NOT ? AND kind <> ? LIMIT 1`,
      chatId,
      MessageAuthor.Account,
      ChatItemKind.SessionLost,
    );
  }

  public listHistory(chatId: string): ChatHistory {
    const list = (filter: string, limit: number, ...values: string[]) =>
      this.all(
        `SELECT * FROM item WHERE chat_id = ? AND ${IS_VISIBLE} AND ${filter}
         LIMIT ?`,
        chatId,
        ...values,
        limit,
      );
    const isRequest = 'author = ? AND status = ? ORDER BY position';
    const request = [MessageAuthor.Account, MessageDelivery.Delivered];
    const latest = [
      list(
        'kind <> ? ORDER BY position DESC',
        HISTORY_ITEMS,
        ChatItemKind.Action,
      ),
      list(
        'kind = ? ORDER BY position DESC',
        HISTORY_ACTIONS,
        ChatItemKind.Action,
      ),
    ];
    const rows = [
      ...latest.flat(),
      ...list(isRequest, 1, ...request),
      ...list(`${isRequest} DESC`, 1, ...request),
    ];
    const byId = new Map(rows.map((row) => [row.id, toItem(row)]));
    return {
      items: [...byId.values()].toSorted((a, b) => a.position - b.position),
      isComplete:
        latest[0]!.length < HISTORY_ITEMS &&
        latest[1]!.length < HISTORY_ACTIONS,
    };
  }

  public addItem(item: NewChatItem): void {
    const fields = toItemFields(item);
    this.prepare(
      `INSERT INTO item (id, chat_id, run_id, position, kind, status,
           created_at, author, text, title, description, options, questions)
         VALUES ($id, $chatId, $runId, $position, $kind, $status,
           $createdAt, $author, $text, $title, $description, $options, $questions)`,
    ).run({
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
      `SELECT * FROM item WHERE chat_id = ? AND ${IS_OPEN} AND ${IS_VISIBLE}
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
      `SELECT * FROM item WHERE run_id = ? AND ${IS_VISIBLE}
         AND kind = ? AND status = ?
       ORDER BY position`,
      runId,
      ChatItemKind.Message,
      MessageDelivery.Undelivered,
    ).map((row) => toItem(row) as AccountMessageDto);
  }

  public markSending(messageId: string): void {
    this.run('UPDATE item SET is_sending = 1 WHERE id = ?', messageId);
  }

  public findRuntimeSession(chatId: string): SavedSession | null {
    const row = this.get(
      `SELECT runtime_session_id, instructions_hash, memory_hash FROM chat
       WHERE id = ? AND is_deleted = 0 AND runtime_session_id IS NOT NULL`,
      chatId,
    );
    return row
      ? {
          id: String(row.runtime_session_id),
          instructionsHash: row.instructions_hash as string | null,
          memoryHash: row.memory_hash as string | null,
        }
      : null;
  }

  public saveRuntimeSession(
    chatId: string,
    { id, instructionsHash, memoryHash }: SavedSession,
  ): void {
    this.run(
      `UPDATE chat SET runtime_session_id = ?, instructions_hash = ?,
         memory_hash = ?, needs_digest = 0 WHERE id = ?`,
      id,
      instructionsHash,
      memoryHash,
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
      'SELECT 1 FROM chat WHERE id = ? AND needs_digest = 1 AND is_deleted = 0',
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
    return this.all(
      'SELECT id FROM chat WHERE agent_id = ? AND is_deleted = 0',
      agentId,
    ).map((row) => String(row.id));
  }

  public isAgentDeleted(agentId: string): boolean {
    return !!this.get('SELECT 1 FROM deleted_agent WHERE id = ?', agentId);
  }

  public hasUnerasedChats(agentId: string): boolean {
    return !!this.get(
      'SELECT 1 FROM chat WHERE agent_id = ? AND is_deleted = 1',
      agentId,
    );
  }

  public deleteAgent(agentId: string): void {
    this.run('INSERT OR IGNORE INTO deleted_agent (id) VALUES (?)', agentId);
    for (const chatId of this.listAgentChatIds(agentId)) {
      this.run('UPDATE chat SET is_deleted = 1 WHERE id = ?', chatId);
      this.touch(Entity.DeletedChat, chatId, chatId);
    }
  }

  public restoreAgent(agentId: string): void {
    this.run('DELETE FROM deleted_agent WHERE id = ?', agentId);
    const mainChatId = mainChatIdOf(agentId);
    const deletion = this.get(
      'DELETE FROM change WHERE entity = ? AND entity_id = ? RETURNING seq',
      Entity.DeletedChat,
      mainChatId,
    );
    // Новый главный чат получит тот же id, и его изменения заменили бы эту строку.
    // Клиент, который был не в сети, не узнал бы, что прежний чат стёрт.
    if (deletion)
      this.touch(Entity.DeletedChat, `erased:${mainChatId}`, mainChatId);
  }

  public eraseDeleted(): boolean {
    return withStoreErrors(() => this.eraser.erase(ERASE_TIME_MS));
  }

  public truncateLog(): boolean {
    return !this.get('PRAGMA wal_checkpoint(TRUNCATE)')?.busy;
  }

  public deleteBackup(): void {
    const file = this.database.location();
    if (file) removeBackup(file);
  }

  public close(): void {
    this.events.complete();
    this.database.close();
    this.removeReplacedLog();
  }

  private inTransaction<T>(work: () => T): T {
    return withStoreErrors(() => inTransaction(this.database, work));
  }

  private isChatDeleted(id: string): boolean {
    return !!this.get('SELECT 1 FROM chat WHERE id = ? AND is_deleted = 1', id);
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

  /** Место занимает только новое, а с ним чату в архиве не место. */
  private takePosition(chatId: string): number {
    this.restoreChat(chatId);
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
    const row = this.prepare(
      `SELECT max(position) AS position FROM item
         WHERE chat_id = $chatId AND author = 'agent' AND position < (
           SELECT coalesce(min(position), $end) FROM item
           WHERE chat_id = $chatId AND ${IS_OPEN} AND status = $streaming
         )`,
    ).get({
      $chatId: chatId,
      $streaming: MessageStatus.Streaming,
      $end: Number.MAX_SAFE_INTEGER,
    });
    return Number(row?.position ?? 0);
  }

  private latestMessage(chatId: string): LatestMessageDto | undefined {
    const row = this.get(
      `SELECT author, substr(text, 1, ${PREVIEW_LENGTH}) AS text, created_at
       FROM item WHERE chat_id = ? AND author IS NOT NULL AND status <> ?
       ORDER BY position DESC LIMIT 1`,
      chatId,
      MessageStatus.Streaming,
    );
    return (
      row && {
        author: row.author as MessageAuthor,
        text: String(row.text),
        createdAt: String(row.created_at),
      }
    );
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
   * От законченных сообщений, одобрений, вопросов и неизвестной доставки зависят
   * отметки чата и его строка в списке.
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

  private toEvent(seq: number, { entity, id, chatId }: Change): ChatStoreEvent {
    switch (entity) {
      case Entity.Chat:
        return {
          event: ChatEvent.ChatChanged,
          data: { seq, chat: this.getChat(id) },
        };
      case Entity.DeletedChat:
        return { event: ChatEvent.ChatDeleted, data: { seq, chatId } };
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

  /** Разбор запроса часто дольше его выполнения. */
  private prepare(sql: string): StatementSync {
    const known = this.statements.get(sql);
    if (known) return known;
    const statement = this.database.prepare(sql);
    this.statements.set(sql, statement);
    return statement;
  }

  private get(sql: string, ...values: SQLInputValue[]): Row | undefined {
    return withStoreErrors(() => this.prepare(sql).get(...values));
  }

  private all(sql: string, ...values: SQLInputValue[]): Row[] {
    return withStoreErrors(() => this.prepare(sql).all(...values));
  }

  private run(sql: string, ...values: SQLInputValue[]): void {
    withStoreErrors(() => this.prepare(sql).run(...values));
  }
}
