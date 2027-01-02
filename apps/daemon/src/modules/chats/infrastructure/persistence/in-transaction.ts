import type { DatabaseSync } from 'node:sqlite';

export const inTransaction = <T>(database: DatabaseSync, work: () => T): T => {
  database.exec('BEGIN IMMEDIATE');
  try {
    const result = work();
    database.exec('COMMIT');
    return result;
  } catch (error) {
    // Когда кончается место на диске, SQLite иногда отменяет транзакцию сам.
    if (database.isTransaction) database.exec('ROLLBACK');
    throw error;
  }
};
