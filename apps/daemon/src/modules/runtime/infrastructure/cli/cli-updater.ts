import { isNewerVersion } from '../../../../shared/is-newer-version.js';
import { redact } from '../../../../shared/program-output.js';
import { RuntimeUpdater } from '../../application/ports/index.js';

import type { Executable } from './executable.js';
import type { Executables } from './executables.js';
import { readVersion } from './read-version.js';

const DOWNLOAD_TIMEOUT_MS = 30_000;

type Installer = Readonly<{
  url: string;
  shell: 'bash' | 'sh';
  environment?: NodeJS.ProcessEnv;
}>;

/**
 * Обновляет CLI его же командой: только она знает, как его поставили. Если CLI
 * нет или он ещё не умел обновляться, запускает официальный установщик.
 */
export abstract class CliUpdater extends RuntimeUpdater {
  protected abstract readonly command: string;
  protected abstract readonly installer: Installer;
  /** Версия, с которой есть команда `update`. Не указана, если была всегда. */
  protected readonly updateCommandSince?: string;

  constructor(private readonly executables: Executables) {
    super();
  }

  public override async update(signal: AbortSignal): Promise<void> {
    const cli = await this.executables.find(this.command);
    if (!cli) await this.install(signal);
    else if (await this.hasUpdateCommand(cli))
      await cli.complete(['update'], { signal });
    else await this.replace(cli, signal);
  }

  private async hasUpdateCommand(cli: Executable): Promise<boolean> {
    return (
      !this.updateCommandSince ||
      !isNewerVersion(this.updateCommandSince, await readVersion(cli))
    );
  }

  /** Копию из npm установщик не трогает, и в PATH она может остаться первой. */
  private async replace(cli: Executable, signal: AbortSignal): Promise<void> {
    const previousVersion = await readVersion(cli);
    await this.install(signal);

    const current = await this.executables.find(this.command);
    if (current && (await readVersion(current)) === previousVersion)
      throw new Error(
        `${redact(current.path)} is still ${previousVersion} and comes first in PATH. Remove it or update it the way it was installed`,
      );
  }

  private async install(signal: AbortSignal): Promise<void> {
    const { url, shell, environment } = this.installer;
    const executable = await this.executables.find(shell);
    if (!executable) throw new Error(`${shell} is not installed`);

    const response = await fetch(url, {
      signal: AbortSignal.any([
        signal,
        AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
      ]),
    });
    if (!response.ok)
      throw new Error(`${url} answered with status ${response.status}`);

    await executable.complete(['-s'], {
      input: await response.text(),
      environment,
      signal,
    });
    // Установщик мог дописать свою папку в настройки shell.
    this.executables.forgetShellPath();
  }
}
