import { accessSync, constants, existsSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

const SQLITE_BUSY = 5;

const TRANSACTIONS = {
  // Общую блокировку SQLite берёт не на BEGIN, а на первом чтении.
  shared: 'BEGIN; SELECT count(*) FROM sqlite_master',
  exclusive: 'BEGIN EXCLUSIVE',
} as const;

type LockOptions = Readonly<{
  mode: keyof typeof TRANSACTIONS;
  /** Сколько ждать того, кто занял файл. */
  timeoutMs: number;
}>;

export type FileLock = Readonly<{ release: () => void }>;

/**
 * Блокирует файл через SQLite: так это работает на всех системах, и блокировка
 * пропадает вместе с процессом, даже если он упал. Возвращает `null`, если файл
 * занят.
 */
export const lockFile = (
  path: string,
  { mode, timeoutMs }: LockOptions,
): FileLock | null => {
  // Файл только для чтения SQLite открыл бы без ошибки, но не заблокировал бы.
  if (existsSync(path)) accessSync(path, constants.W_OK);

  const file = new DatabaseSync(path, { timeout: timeoutMs });
  try {
    fillOnce(file);
    file.exec(TRANSACTIONS[mode]);
    return { release: () => file.close() };
  } catch (error) {
    file.close();
    if (isBusy(error)) return null;
    throw error;
  }
};

/** Пустой файл SQLite заполнял бы при каждой блокировке, а диск бывает полон. */
const fillOnce = (file: DatabaseSync): void => {
  const isEmpty = !file.prepare('PRAGMA user_version').get()?.user_version;
  if (isEmpty) file.exec('PRAGMA user_version = 1');
};

const isBusy = (error: unknown): boolean =>
  error instanceof Error && 'errcode' in error && error.errcode === SQLITE_BUSY;
