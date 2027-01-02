import {
  closeSync,
  fsyncSync,
  openSync,
  renameSync,
  writeFileSync,
} from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

import { ChatsBackupFailed } from './chats-database.exceptions.js';
import {
  backupPath,
  OWNER_ONLY_FILE,
  removeUnfinishedBackup,
  unfinishedBackupPath,
} from './database-files.js';

/**
 * Копия одна, новая заменяет прежнюю. То, что ещё лежит в WAL, в неё входит.
 *
 * Вызывается внутри транзакции миграции, чтобы базу никто не изменил между ними.
 * Поэтому соединение своё: `VACUUM` внутри транзакции не работает.
 */
export const createBackup = (file: string): void => {
  const unfinished = unfinishedBackupPath(file);
  try {
    removeUnfinishedBackup(file);
    // SQLite сам создал бы файл, который могут читать другие пользователи.
    writeFileSync(unfinished, '', { mode: OWNER_ONLY_FILE });
    copy(file, unfinished);
    flush(unfinished);
    renameSync(unfinished, backupPath(file));
  } catch (error) {
    removeUnfinishedBackup(file);
    throw new ChatsBackupFailed(file, error);
  }
};

const copy = (file: string, target: string): void => {
  const database = new DatabaseSync(file, { readOnly: true });
  try {
    database.prepare('VACUUM INTO ?').run(target);
  } finally {
    database.close();
  }
};

/** Без этого копия могла бы не пережить отключение питания, а миграция — да. */
const flush = (file: string): void => {
  const descriptor = openSync(file, 'r+');
  try {
    fsyncSync(descriptor);
  } finally {
    closeSync(descriptor);
  }
};
