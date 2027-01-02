import { Injectable } from '@nestjs/common';

import { isNewerVersion } from '../../../../shared/is-newer-version.js';
import { MURR_VERSION } from '../../../../shared/murr-version.js';
import { isReleaseVersion } from '../../domain/index.js';
import { MurrBuiltFromSource } from '../exceptions/index.js';
import { Installer, ReleaseSource } from '../ports/index.js';

@Injectable()
export class UpdateMurrUseCase {
  constructor(
    private readonly releases: ReleaseSource,
    private readonly installer: Installer,
  ) {}

  /** Возвращает `false`, если установлена последняя версия. */
  public async execute(currentVersion = MURR_VERSION): Promise<boolean> {
    if (!isReleaseVersion(currentVersion)) throw new MurrBuiltFromSource();

    const release = await this.releases.latest();
    if (!isNewerVersion(release.version, currentVersion)) return false;

    await this.installer.install(release);
    return true;
  }
}
