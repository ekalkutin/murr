import { spawn } from 'node:child_process';
import { userInfo } from 'node:os';
import { addAbortSignal } from 'node:stream';

const TIMEOUT_MS = 10_000;
/** Отделяет PATH от того, что печатают при запуске настройки shell. */
const MARK = '__MURR_PATH__';
const MARKED_PATH = new RegExp(`${MARK}(.*)${MARK}`);

/**
 * PATH из терминала пользователя. У службы он короче: nvm, mise и установщики
 * CLI дописывают свои папки в настройки shell. Пустая строка, если не вышло.
 */
export const readShellPath = async (): Promise<string> => {
  const { shell } = userInfo();
  if (!shell) return '';

  const signal = AbortSignal.timeout(TIMEOUT_MS);
  const child = spawn(shell, ['-ilc', `printf '${MARK}%s${MARK}' "$PATH"`], {
    // Своя сессия: интерактивный shell не заберёт терминал у `murr start`.
    detached: true,
    stdio: ['ignore', 'pipe', 'ignore'],
    signal,
    killSignal: 'SIGKILL',
  });
  child.on('error', () => child.stdout.destroy());

  let output = '';
  try {
    // Не ждём конца вывода: его может держать процесс, запущенный из настроек.
    for await (const chunk of addAbortSignal(signal, child.stdout)) {
      output += String(chunk);
      const path = MARKED_PATH.exec(output)?.[1];
      if (path !== undefined) return path;
    }
  } catch {
    return '';
  }
  return '';
};
