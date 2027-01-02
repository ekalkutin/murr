import { execFile } from 'node:child_process';
import { delimiter, dirname } from 'node:path';
import { promisify } from 'node:util';

import { Injectable } from '@nestjs/common';

import { MACHINE_UPDATE_LIMIT_MS } from '@murr/contracts/server/machines';

import { UpdateFailed } from '../../application/exceptions/index.js';
import { BackgroundUpdate } from '../../application/ports/index.js';

const execFileAsync = promisify(execFile);

const UNIT_NAME = 'murr-update';
/** Определяют, куда установлен Murr. Новый unit получает не всё окружение службы. */
const INHERITED_VARIABLES = ['MURR_HOME', 'XDG_DATA_HOME', 'XDG_CONFIG_HOME'];

@Injectable()
export class SystemdUpdate extends BackgroundUpdate {
  /** systemd передаёт свой PID-маркер только процессу, который запустил сам. */
  public override readonly isSupported =
    process.env.SYSTEMD_EXEC_PID === String(process.pid);

  public override async run(): Promise<void> {
    const [node = '', murr = ''] = process.argv;

    try {
      await execFileAsync('systemd-run', [
        '--user',
        '--wait',
        '--collect',
        '--quiet',
        `--unit=${UNIT_NAME}`,
        `--property=RuntimeMaxSec=${MACHINE_UPDATE_LIMIT_MS / 1000}`,
        ...this.environment(node),
        node,
        murr,
        'update',
      ]);
    } catch (error) {
      throw new UpdateFailed({ cause: error });
    }
  }

  private environment(node: string): string[] {
    const inherited = INHERITED_VARIABLES.flatMap((name) => {
      const value = process.env[name];
      return value ? [`--setenv=${name}=${value}`] : [];
    });
    // Node из nvm известен только терминалу, без него установщик скачал бы свой.
    const path = [dirname(node), process.env.PATH].join(delimiter);

    return [...inherited, `--setenv=PATH=${path}`];
  }
}
