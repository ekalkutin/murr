import { RuntimeStatus } from '@murr/contracts/server/machines';

import { isNewerVersion } from '../../../../shared/is-newer-version.js';
import { RuntimeDetector } from '../../application/ports/index.js';
import type { DetectedRuntime } from '../../domain/entities/index.js';

import type { Executable } from './executable.js';
import type { Executables } from './executables.js';
import type { LatestVersions } from './latest-versions.js';
import { readVersion } from './read-version.js';

/** Runtime, который работает через CLI, установленный пользователем. */
export abstract class CliDetector extends RuntimeDetector {
  protected abstract readonly command: string;
  protected abstract readonly minimumVersion: string;
  protected abstract readonly packageName: string;

  constructor(
    private readonly executables: Executables,
    private readonly latestVersions: LatestVersions,
  ) {
    super();
  }

  public override async detect(): Promise<DetectedRuntime> {
    const { kind } = this;
    const cli = await this.executables.find(this.command);
    if (!cli)
      return {
        kind,
        status: RuntimeStatus.NotInstalled,
        version: null,
        availableVersion: null,
      };

    const version = await readVersion(cli);
    const [status, availableVersion] = await Promise.all([
      this.statusOf(cli, version),
      this.versionNewerThan(version),
    ]);
    return { kind, status, version, availableVersion };
  }

  /** Вход по API-ключу не считается. */
  protected abstract hasSubscription(cli: Executable): Promise<boolean>;

  private async versionNewerThan(version: string): Promise<string | null> {
    const latest = await this.latestVersions.find(this.packageName);

    return latest && isNewerVersion(latest, version) ? latest : null;
  }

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
