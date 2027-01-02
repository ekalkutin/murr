import {
  RuntimeStatus,
  type ReportedRuntimeDto,
} from '@murr/contracts/server/machines';

import { isNewerVersion } from '../../../../shared/is-newer-version.js';
import { RuntimeDetector } from '../../application/ports/index.js';

import type { Executable } from './executable.js';
import type { Executables } from './executables.js';

const VERSION = /\d+\.\d+\.\d+/;

/** Runtime, который работает через CLI, установленный пользователем. */
export abstract class CliDetector extends RuntimeDetector {
  protected abstract readonly command: string;
  protected abstract readonly minimumVersion: string;

  constructor(private readonly executables: Executables) {
    super();
  }

  public override async detect(): Promise<ReportedRuntimeDto> {
    const { kind } = this;
    const cli = await this.executables.find(this.command);
    if (!cli)
      return { kind, status: RuntimeStatus.NotInstalled, version: null };

    const { stdout, stderr } = await cli.run('--version');
    const version = VERSION.exec(stdout)?.[0];
    if (!version)
      throw new Error(`${cli.path} did not tell its version. ${stderr}`.trim());

    return { kind, status: await this.statusOf(cli, version), version };
  }

  /** Вход по API-ключу не считается. */
  protected abstract hasSubscription(cli: Executable): Promise<boolean>;

  private async statusOf(
    cli: Executable,
    version: string,
  ): Promise<RuntimeStatus> {
    if (isNewerVersion(this.minimumVersion, version))
      return RuntimeStatus.Outdated;

    return (await this.hasSubscription(cli))
      ? RuntimeStatus.Ready
      : RuntimeStatus.SignedOut;
  }
}
