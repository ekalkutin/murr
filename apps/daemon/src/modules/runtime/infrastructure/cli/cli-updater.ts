import { RuntimeUpdater } from '../../application/ports/index.js';

import type { Executables } from './executables.js';

const DOWNLOAD_TIMEOUT_MS = 30_000;

type Installer = Readonly<{
  url: string;
  shell: 'bash' | 'sh';
  environment?: NodeJS.ProcessEnv;
}>;

/**
 * Обновляет CLI его же командой: только она знает, как его поставили. Если CLI
 * нет, запускает официальный установщик.
 */
export abstract class CliUpdater extends RuntimeUpdater {
  protected abstract readonly command: string;
  protected abstract readonly installer: Installer;

  constructor(private readonly executables: Executables) {
    super();
  }

  public override async update(): Promise<void> {
    const cli = await this.executables.find(this.command);
    if (cli) await cli.complete(['update']);
    else await this.install();
  }

  private async install(): Promise<void> {
    const { url, shell, environment } = this.installer;
    const executable = await this.executables.find(shell);
    if (!executable) throw new Error(`${shell} is not installed`);

    const response = await fetch(url, {
      signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
    });
    if (!response.ok)
      throw new Error(`${url} answered with status ${response.status}`);

    await executable.complete(['-s'], {
      input: await response.text(),
      environment,
    });
  }
}
