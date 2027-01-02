import { constants } from 'node:fs';
import { access, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { delimiter, isAbsolute, join } from 'node:path';

import { Executable } from './executable.js';

/** Запуск shell недёшев, а его настройки меняются редко. */
const SHELL_PATH_LIFETIME_MS = 10 * 60_000;

/** Находит программы так же, как терминал пользователя. */
export class Executables {
  private shellPath?: Promise<string>;
  private shellPathReadAt = -Infinity;

  constructor(private readonly readShellPath: () => Promise<string>) {}

  /** `command` — имя или полный путь. */
  public async find(command: string): Promise<Executable | null> {
    const folders = await this.searchFolders();
    const paths = isAbsolute(command)
      ? [command]
      : folders.map((folder) => join(folder, command));

    for (const path of paths)
      if (await isExecutable(path))
        return new Executable(path, folders.join(delimiter));
    return null;
  }

  public forgetShellPath(): void {
    this.shellPathReadAt = -Infinity;
  }

  private async searchFolders(): Promise<string[]> {
    if (Date.now() - this.shellPathReadAt > SHELL_PATH_LIFETIME_MS) {
      this.shellPath = this.readShellPath();
      this.shellPathReadAt = Date.now();
    }
    const paths = [
      await this.shellPath,
      process.env.PATH,
      // Сюда ставят CLI их установщики, но в PATH эта папка есть не у всех.
      join(homedir(), '.local', 'bin'),
    ];

    return [
      ...new Set(
        paths
          .flatMap((path) => path?.split(delimiter) ?? [])
          .filter(isAbsolute),
      ),
    ];
  }
}

const isExecutable = async (path: string): Promise<boolean> => {
  try {
    await access(path, constants.X_OK);
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
};
