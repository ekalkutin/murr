import {
  chmodSync,
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readlinkSync,
  realpathSync,
  rmSync,
  statSync,
} from 'node:fs';
import { dirname, resolve } from 'node:path';

const OWNER_ONLY_FOLDER = 0o700;
export const OWNER_ONLY_FILE = 0o600;

export const backupPath = (file: string): string => `${file}.backup`;
export const unfinishedBackupPath = (file: string): string =>
  `${file}.backup-unfinished`;
export const walPath = (file: string): string => `${file}-wal`;
const sharedMemoryPath = (file: string): string => `${file}-shm`;

const inodeOf = (path: string): bigint | undefined =>
  statSync(path, { bigint: true, throwIfNoEntry: false })?.ino;

/**
 * Запоминает файлы открытой базы. Вызовите результат, когда закроете её: если
 * базу за это время заменили другой, например из копии, он уберёт прежний WAL.
 * SQLite его оставляет и записал бы в новую базу.
 */
export const watchReplacement = (file: string): (() => void) => {
  const inode = inodeOf(file);
  const logs = [walPath(file), sharedMemoryPath(file)].map(
    (path) => [path, inodeOf(path)] as const,
  );
  return () => {
    if (inodeOf(file) === inode) return;
    for (const [path, known] of logs)
      if (inodeOf(path) === known) rmSync(path, { force: true });
  };
};

/** SQLite держит WAL рядом с настоящим файлом, а не со ссылкой на него. */
export const resolveDatabaseFile = (path: string): string => {
  if (existsSync(path)) return realpathSync(path);
  try {
    return resolve(dirname(path), readlinkSync(path));
  } catch {
    return path;
  }
};

/** Доступ только владельцу, даже если файлы уже были и с другими правами. */
export const restrictAccess = (path: string, file: string): void => {
  const folder = dirname(path);
  mkdirSync(folder, { recursive: true, mode: OWNER_ONLY_FOLDER });
  chmodSync(folder, OWNER_ONLY_FOLDER);
  // SQLite создал бы файл, который могут читать другие пользователи.
  closeSync(openSync(file, 'a', OWNER_ONLY_FILE));
  for (const existing of [file, walPath(file), sharedMemoryPath(file)])
    if (existsSync(existing)) chmodSync(existing, OWNER_ONLY_FILE);
};

export const removeUnfinishedBackup = (file: string): void => {
  const unfinished = unfinishedBackupPath(file);
  for (const leftover of [unfinished, `${unfinished}-journal`])
    rmSync(leftover, { force: true });
};

export const removeBackup = (file: string): void => {
  rmSync(backupPath(file), { force: true });
  removeUnfinishedBackup(file);
};

/** Сам файл последним: если прервать, повтор всё доделает. */
export const removeDatabase = (path: string): void => {
  const file = resolveDatabaseFile(path);
  removeBackup(file);
  for (const part of [walPath(file), sharedMemoryPath(file), file, path])
    rmSync(part, { force: true });
};
