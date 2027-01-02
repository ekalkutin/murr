import { existsSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

import type { DaemonLock } from '../../../machine/index.js';

import { createBackup } from './backup.js';
import {
  ChatsDatabaseMissing,
  ChatsDatabaseTooNew,
  ChatsOfAnotherMachine,
} from './chats-database.exceptions.js';
import {
  backupPath,
  removeDatabase,
  resolveDatabaseFile,
  restrictAccess,
  walPath,
} from './database-files.js';
import { eraseDeleted } from './erase-deleted.js';
import { inTransaction } from './in-transaction.js';
import { MIGRATIONS } from './migrations.js';
import { isBusy } from './sqlite-errors.js';

const OPENING_TIMEOUT_MS = 5000;
const OPENING_RETRY_MS = 20;
/** Ожидание останавливает весь daemon, поэтому дальше пробуем снова сами. */
const WRITING_TIMEOUT_MS = 50;

/** Второй daemon прервал бы работу первого, поэтому без неё базу не открыть. */
type AcquiredLock = Pick<DaemonLock, 'isAcquired'>;

type OpenDatabaseOptions = Readonly<{
  path: string;
  machineId: string;
  /** Отпускайте её только после того, как закроете базу. */
  lock: AcquiredLock;
  migrations?: readonly string[];
}>;

/**
 * Повреждённую, пропавшую базу и чужие чаты не заменяет, а бросает ошибку. В
 * daemon нужен `tryOpenDatabase()`: из-за чатов он останавливаться не должен.
 *
 * Копировать базу можно только вместе с файлом `-wal`: в нём последние изменения.
 */
export const openDatabase = (options: OpenDatabaseOptions): DatabaseSync => {
  requireLock(options.lock);

  const deadline = performance.now() + OPENING_TIMEOUT_MS;
  for (;;)
    try {
      return open(options);
    } catch (error) {
      // При переходе на WAL и его очистке SQLite не ждёт других, несмотря на срок.
      if (!isBusy(error) || performance.now() > deadline) throw error;
      pause(OPENING_RETRY_MS);
    }
};

/** Если чаты открыть нельзя, daemon работает без них и показывает `problem`. */
export const tryOpenDatabase = (
  options: OpenDatabaseOptions,
): Readonly<
  | { database: DatabaseSync; problem: null }
  | { database: null; problem: unknown }
> => {
  requireLock(options.lock);
  try {
    return { database: openDatabase(options), problem: null };
  } catch (problem) {
    return { database: null, problem };
  }
};

/**
 * Удаляет чаты вместе с копией, не открывая базу: она может быть чужой или
 * повреждённой. Только по прямой просьбе пользователя.
 */
export const deleteDatabase = (path: string, lock: AcquiredLock): void => {
  requireLock(lock);
  removeDatabase(path);
};

const requireLock = ({ isAcquired }: AcquiredLock): void => {
  if (!isAcquired) throw new Error('Acquire DaemonLock before opening chats');
};

const pause = (ms: number): void => {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
};

const open = ({
  path,
  machineId,
  migrations = MIGRATIONS,
}: OpenDatabaseOptions): DatabaseSync => {
  const file = resolveDatabaseFile(path);
  // SQLite стёр бы этот WAL, когда создавал бы новую базу.
  const isMissing =
    !existsSync(file) &&
    (existsSync(walPath(file)) || existsSync(backupPath(file)));
  if (isMissing) throw new ChatsDatabaseMissing(file);
  restrictAccess(path, file);

  const database = new DatabaseSync(file, {
    timeout: OPENING_TIMEOUT_MS,
    // Иначе миграция, которая пересоздаёт таблицу `chat`, удалила бы всю историю.
    enableForeignKeyConstraints: false,
  });
  try {
    const version = readVersion(database);
    if (version === 0 && existsSync(backupPath(file)))
      throw new ChatsDatabaseMissing(file);
    if (version > migrations.length) throw new ChatsDatabaseTooNew(file);
    if (version > 0) checkMachine(database, file, machineId);

    database.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = FULL;
      PRAGMA secure_delete = ON;
    `);
    // Иначе удалённые чаты попали бы в копию.
    if (version > 0 && version < migrations.length)
      while (eraseDeleted(database, Infinity));

    migrate(database, file, migrations);
    claim(database, file, machineId);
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

const readVersion = (database: DatabaseSync): number =>
  Number(database.prepare('PRAGMA user_version').get()?.user_version);

const migrate = (
  database: DatabaseSync,
  file: string,
  migrations: readonly string[],
): void =>
  inTransaction(database, () => {
    // Пока ждали своей очереди, базу мог обновить другой процесс.
    const version = readVersion(database);
    if (version > migrations.length) throw new ChatsDatabaseTooNew(file);
    if (version === migrations.length) return;
    if (version > 0) createBackup(file);

    for (const sql of migrations.slice(version)) database.exec(sql);
    if (database.prepare('PRAGMA foreign_key_check').get())
      throw new Error('A migration has left runs or items without their chat');
    database.exec(`PRAGMA user_version = ${migrations.length}`);
  });

/** Возвращает, записана ли в базе машина. */
const checkMachine = (
  database: DatabaseSync,
  file: string,
  machineId: string,
): boolean => {
  const machine = database.prepare('SELECT id FROM machine').get();
  if (machine && machine.id !== machineId)
    throw new ChatsOfAnotherMachine(file);
  return !!machine;
};

const claim = (
  database: DatabaseSync,
  file: string,
  machineId: string,
): void => {
  if (checkMachine(database, file, machineId)) return;
  inTransaction(database, () => {
    if (!checkMachine(database, file, machineId))
      database.prepare('INSERT INTO machine (id) VALUES (?)').run(machineId);
  });
};
