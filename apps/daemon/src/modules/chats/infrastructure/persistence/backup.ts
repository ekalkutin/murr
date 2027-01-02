import {
  closeSync,
  fsyncSync,
  openSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

import { ChatsBackupFailed } from './chats-database.exceptions.js';

export const OWNER_ONLY_FILE = 0o600;

const backupPath = (path: string): string => `${path}.backup`;
const unfinishedPath = (path: string): string => `${path}.backup-unfinished`;

/**
 * Копия одна, новая заменяет прежнюю. То, что ещё лежит в WAL, в неё входит.
 *
 * Вызывается внутри транзакции миграции, чтобы базу никто не изменил между ними.
 * Поэтому соединение своё: `VACUUM` внутри транзакции не работает.
 */
export const createBackup = (path: string): void => {
  const unfinished = unfinishedPath(path);
  try {
    rmSync(unfinished, { force: true });
    // SQLite сам создал бы файл, который могут читать другие пользователи.
    writeFileSync(unfinished, '', { mode: OWNER_ONLY_FILE });
    copy(path, unfinished);
    flush(unfinished);
    renameSync(unfinished, backupPath(path));
  } catch (error) {
    rmSync(unfinished, { force: true });
    throw new ChatsBackupFailed(path, error);
  }
};

export const deleteBackup = (path: string): void => {
  for (const file of [backupPath(path), unfinishedPath(path)])
    rmSync(file, { force: true });
};

const copy = (path: string, target: string): void => {
  const database = new DatabaseSync(path, { readOnly: true });
  try {
    database.prepare('VACUUM INTO ?').run(target);
  } finally {
    database.close();
  }
};

/** Без этого копия могла бы не пережить отключение питания, а миграция — да. */
const flush = (path: string): void => {
  const file = openSync(path, 'r+');
  try {
    fsyncSync(file);
  } finally {
    closeSync(file);
  }
};
