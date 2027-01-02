import { chmodSync, closeSync, existsSync, mkdirSync, openSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { createBackup, OWNER_ONLY_FILE } from './backup.js';
import {
  ChatsDatabaseMissing,
  ChatsDatabaseTooNew,
  ChatsOfAnotherMachine,
} from './chats-database.exceptions.js';
import { inTransaction } from './in-transaction.js';
import { MIGRATIONS } from './migrations.js';

const OWNER_ONLY_FOLDER = 0o700;
const OPENING_TIMEOUT_MS = 5000;
/** Ожидание останавливает весь daemon, поэтому дальше пробуем снова сами. */
const WRITING_TIMEOUT_MS = 50;

/**
 * Открывайте только после `DaemonLock.acquire()`: второй daemon прервал бы
 * работу первого. Повреждённую базу и чужие чаты не заменяет, а бросает ошибку.
 *
 * Копировать базу можно только вместе с файлом `-wal`: в нём последние изменения.
 */
export const openDatabase = (
  path: string,
  machineId: string,
  migrations: readonly string[] = MIGRATIONS,
): DatabaseSync => {
  prepareFiles(path);

  const database = new DatabaseSync(path, {
    timeout: OPENING_TIMEOUT_MS,
    // Иначе миграция, которая пересоздаёт таблицу `chat`, удалила бы всю историю.
    enableForeignKeyConstraints: false,
  });
  try {
    database.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = FULL;
      PRAGMA secure_delete = ON;
    `);
    const version = readVersion(database);
    if (version > migrations.length) throw new ChatsDatabaseTooNew(path);
    if (version > 0) checkMachine(database, path, machineId);

    migrate(database, path, migrations);
    claim(database, path, machineId);
    database.exec(`
      PRAGMA foreign_keys = ON;
      PRAGMA busy_timeout = ${WRITING_TIMEOUT_MS};
    `);
    // Убирает из WAL то, что не успели стереть до прошлой остановки.
    database.prepare('PRAGMA wal_checkpoint(TRUNCATE)').get();
    return database;
  } catch (error) {
    database.close();
    throw error;
  }
};

const prepareFiles = (path: string): void => {
  const folder = dirname(path);
  const wal = `${path}-wal`;
  // SQLite стёр бы этот WAL, когда создавал бы новую базу.
  if (!existsSync(path) && existsSync(wal))
    throw new ChatsDatabaseMissing(path);

  mkdirSync(folder, { recursive: true, mode: OWNER_ONLY_FOLDER });
  chmodSync(folder, OWNER_ONLY_FOLDER);
  // SQLite создал бы файл, который могут читать другие пользователи.
  closeSync(openSync(path, 'a', OWNER_ONLY_FILE));
  for (const file of [path, wal, `${path}-shm`])
    if (existsSync(file)) chmodSync(file, OWNER_ONLY_FILE);
};

const readVersion = (database: DatabaseSync): number =>
  Number(database.prepare('PRAGMA user_version').get()?.user_version);

const migrate = (
  database: DatabaseSync,
  path: string,
  migrations: readonly string[],
): void =>
  inTransaction(database, () => {
    // Пока ждали своей очереди, базу мог обновить другой процесс.
    const version = readVersion(database);
    if (version > migrations.length) throw new ChatsDatabaseTooNew(path);
    if (version === migrations.length) return;
    if (version > 0) createBackup(path);

    for (const sql of migrations.slice(version)) database.exec(sql);
    if (database.prepare('PRAGMA foreign_key_check').get())
      throw new Error('A migration has left runs or items without their chat');
    database.exec(`PRAGMA user_version = ${migrations.length}`);
  });

/** Возвращает, записана ли в базе машина. */
const checkMachine = (
  database: DatabaseSync,
  path: string,
  machineId: string,
): boolean => {
  const machine = database.prepare('SELECT id FROM machine').get();
  if (machine && machine.id !== machineId)
    throw new ChatsOfAnotherMachine(path);
  return !!machine;
};

const claim = (
  database: DatabaseSync,
  path: string,
  machineId: string,
): void => {
  if (checkMachine(database, path, machineId)) return;
  inTransaction(database, () => {
    if (!checkMachine(database, path, machineId))
      database.prepare('INSERT INTO machine (id) VALUES (?)').run(machineId);
  });
};
