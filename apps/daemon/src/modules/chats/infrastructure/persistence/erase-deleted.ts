import type { DatabaseSync } from 'node:sqlite';

import { inTransaction } from './in-transaction.js';
import { isBusy, isUnavailable } from './sqlite-errors.js';

/** Сначала записи: остальное удалило бы их вместе с собой, и всё сразу. */
const PORTIONS = [
  `DELETE FROM item WHERE rowid IN
     (SELECT rowid FROM item WHERE chat_id = ? LIMIT 10)`,
  `DELETE FROM change WHERE seq IN
     (SELECT seq FROM change WHERE chat_id = ? AND entity <> 'deleted-chat' LIMIT 10)`,
  `DELETE FROM run WHERE rowid IN
     (SELECT rowid FROM run WHERE chat_id = ? LIMIT 10)`,
  'DELETE FROM chat WHERE id = ?',
];

/** Стирает чаты с отметкой `is_deleted`. */
export class DeletedChatsEraser {
  /** Чаты, которые стереть не удалось, и почему. */
  private readonly damaged = new Map<string, unknown>();

  constructor(private readonly database: DatabaseSync) {}

  /**
   * Стирает то, что успеет за это время, из одного чата. Возвращает `false`, если
   * таких чатов не осталось. Повреждённые оставляет напоследок и тогда бросает
   * ошибку.
   */
  public erase(timeMs: number): boolean {
    const chatId = this.database
      .prepare('SELECT id FROM chat WHERE is_deleted = 1')
      .all()
      .map(({ id }) => String(id))
      .find((id) => !this.damaged.has(id));
    if (!chatId) return this.finish();

    try {
      this.eraseChat(chatId, timeMs);
    } catch (error) {
      if (isBusy(error) || isUnavailable(error)) throw error;
      this.damaged.set(chatId, error);
    }
    return true;
  }

  private finish(): boolean {
    const [failure] = this.damaged;
    // В следующий раз попробуем снова.
    this.damaged.clear();
    if (!failure) return false;

    const [chatId, cause] = failure;
    throw new Error(`Could not erase the deleted chat ${chatId}`, { cause });
  }

  private eraseChat(chatId: string, timeMs: number): void {
    const portions = PORTIONS.map((sql) => this.database.prepare(sql));
    const erasePortion = () =>
      portions.some((portion) => portion.run(chatId).changes > 0);
    const deadline = performance.now() + timeMs;
    inTransaction(this.database, () => {
      while (erasePortion() && performance.now() < deadline);
    });
  }
}
