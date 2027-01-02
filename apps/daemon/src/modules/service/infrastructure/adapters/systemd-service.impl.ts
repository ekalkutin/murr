import { execFile } from 'node:child_process';
import { access, mkdir, rm, writeFile } from 'node:fs/promises';
import { homedir, userInfo } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

import { Injectable, Logger } from '@nestjs/common';

import { murrHome } from '../../../../shared/murr-home.js';
import { ServiceFailed } from '../../application/exceptions/index.js';
import { SystemService } from '../../application/ports/index.js';
import { systemdUnit } from '../systemd/systemd-unit.js';

const execFileAsync = promisify(execFile);

const UNIT_NAME = 'murr.service';

/** Служба пользователя, а не системы: root не нужен, права как у пользователя. */
@Injectable()
export class SystemdService extends SystemService {
  private readonly logger = new Logger('Service');
  private readonly directory = join(
    process.env.XDG_CONFIG_HOME ?? join(homedir(), '.config'),
    'systemd/user',
  );
  private readonly unitPath = join(this.directory, UNIT_NAME);

  public override async install(): Promise<void> {
    await mkdir(this.directory, { recursive: true });
    await writeFile(this.unitPath, this.createUnit());

    await this.systemctl('daemon-reload');
    await this.systemctl('enable', UNIT_NAME);
    await this.systemctl('restart', UNIT_NAME);
    await this.allowRunningWithoutLogin();
  }

  public override async uninstall(): Promise<void> {
    if (!(await this.isInstalled())) return;

    await this.systemctl('disable', '--now', UNIT_NAME);
    await rm(this.unitPath);
    await this.systemctl('daemon-reload');
  }

  private createUnit(): string {
    const [node = '', murr = ''] = process.argv;

    return systemdUnit({
      command: [node, murr, 'start'],
      environment: {
        NO_COLOR: '1',
        MURR_HOME: murrHome(),
        ...customDirectories(),
      },
    });
  }

  private async isInstalled(): Promise<boolean> {
    return access(this.unitPath).then(
      () => true,
      () => false,
    );
  }

  private async systemctl(...args: string[]): Promise<void> {
    try {
      await execFileAsync('systemctl', ['--user', ...args]);
    } catch (error) {
      const reason =
        error instanceof Error ? error.message.trim() : String(error);
      throw new ServiceFailed(reason, { cause: error });
    }
  }

  /** Без linger служба ждёт входа пользователя и останавливается после выхода. */
  private async allowRunningWithoutLogin(): Promise<void> {
    // Без имени loginctl ищет сессию systemd, а у терминала WSL её нет.
    const { username } = userInfo();

    try {
      await execFileAsync('loginctl', [
        '--no-ask-password',
        'enable-linger',
        username,
      ]);
    } catch {
      if (await this.canRunWithoutLogin(username)) return;

      this.logger.warn(
        `The machine will be online only while you are logged in. To change that, run: sudo loginctl enable-linger ${username}`,
      );
    }
  }

  private async canRunWithoutLogin(username: string): Promise<boolean> {
    return execFileAsync('loginctl', [
      'show-user',
      username,
      '--property=Linger',
      '--value',
    ]).then(
      ({ stdout }) => stdout.trim() === 'yes',
      () => false,
    );
  }
}

/** Без них обновление поставило бы Murr в другую папку. */
const customDirectories = (): Record<string, string> => {
  const { XDG_DATA_HOME, XDG_CONFIG_HOME } = process.env;

  return {
    ...(XDG_DATA_HOME && { XDG_DATA_HOME }),
    ...(XDG_CONFIG_HOME && { XDG_CONFIG_HOME }),
  };
};
