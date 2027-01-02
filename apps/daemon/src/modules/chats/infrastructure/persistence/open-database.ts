import { closeSync, mkdirSync, openSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { ChatsDatabaseTooNew } from './chats-database-too-new.exception.js';
import { inTransaction } from './in-transaction.js';
import { MIGRATIONS } from './migrations.js';

const OWNER_ONLY_FOLDER = 0o700;
const OWNER_ONLY_FILE = 0o600;

const migrate = (
  database: DatabaseSync,
  path: string,
  migrations: readonly string[],
): void => {
  const row = database.prepare('PRAGMA user_version').get();
  const version = Number(row?.user_version);
  if (version > migrations.length) throw new ChatsDatabaseTooNew(path);

  for (const [index, sql] of migrations.entries()) {
    if (index < version) continue;
    inTransaction(database, () => {
      database.exec(sql);
      database.exec(`PRAGMA user_version = ${index + 1}`);
    });
  }
};

/** Повреждённую базу не заменяет новой, а бросает ошибку. */
export const openDatabase = (
  path: string,
  migrations: readonly string[] = MIGRATIONS,
): DatabaseSync => {
  mkdirSync(dirname(path), { recursive: true, mode: OWNER_ONLY_FOLDER });
  // SQLite создал бы файл, который могут читать другие пользователи.
  closeSync(openSync(path, 'a', OWNER_ONLY_FILE));

  const database = new DatabaseSync(path, { timeout: 5000 });
  try {
    database.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = FULL;
      PRAGMA foreign_keys = ON;
      PRAGMA secure_delete = ON;
    `);
    migrate(database, path, migrations);
    return database;
  } catch (error) {
    database.close();
    throw error;
  }
};
