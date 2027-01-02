import type { DatabaseSync } from 'node:sqlite';

import { Logger } from '@nestjs/common';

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
  private readonly logger = new Logger('Chats');
  /** Чаты, которые в этот раз стереть не удалось. */
  private readonly damaged = new Set<string>();

  constructor(private readonly database: DatabaseSync) {}

  /**
   * Стирает то, что успеет за это время, из одного чата. Возвращает `false`, если
   * стирать больше нечего. Повреждённый чат пропускает до следующего раза: из-за
   * него не должны ждать остальные.
   */
  public erase(timeMs: number): boolean {
    const chatId = this.database
      .prepare('SELECT id FROM chat WHERE is_deleted = 1')
      .all()
      .map(({ id }) => String(id))
      .find((id) => !this.damaged.has(id));
    if (!chatId) {
      this.damaged.clear();
      return false;
    }

    try {
      this.eraseChat(chatId, timeMs);
    } catch (error) {
      if (isBusy(error) || isUnavailable(error)) throw error;
      this.logger.error(`Could not erase the deleted chat ${chatId}`, error);
      this.damaged.add(chatId);
    }
    return true;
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
