import type { DatabaseSync } from 'node:sqlite';

import { inTransaction } from './in-transaction.js';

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

/**
 * Стирает то, что успеет за это время, из одного чата с отметкой `is_deleted`.
 * Возвращает `false`, если таких чатов не осталось.
 */
export const eraseDeleted = (
  database: DatabaseSync,
  timeMs: number,
): boolean => {
  const chat = database
    .prepare('SELECT id FROM chat WHERE is_deleted = 1 LIMIT 1')
    .get();
  if (!chat) return false;

  const portions = PORTIONS.map((sql) => database.prepare(sql));
  const erasePortion = () =>
    portions.some((portion) => portion.run(chat.id!).changes > 0);
  const deadline = performance.now() + timeMs;
  inTransaction(database, () => {
    while (erasePortion() && performance.now() < deadline);
  });
  return true;
};
