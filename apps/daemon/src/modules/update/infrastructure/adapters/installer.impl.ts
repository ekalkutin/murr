import { spawn } from 'node:child_process';
import { once } from 'node:events';

import { Injectable } from '@nestjs/common';

import { UpdateFailed } from '../../application/exceptions/index.js';
import { Installer } from '../../application/ports/index.js';
import type { Release } from '../../domain/index.js';

@Injectable()
export class InstallerImpl extends Installer {
  public override async install({ installer }: Release): Promise<void> {
    const shell = spawn('sh', ['-s'], {
      stdio: ['pipe', 'inherit', 'inherit'],
    });
    // Если скрипт прервётся, не дочитав stdin, об этом скажет код выхода.
    shell.stdin.on('error', () => {});
    shell.stdin.end(installer);

    const [code] = await once(shell, 'close').catch((error: unknown) => {
      throw new UpdateFailed({ cause: error });
    });
    if (code !== 0) throw new UpdateFailed();
  }
}
