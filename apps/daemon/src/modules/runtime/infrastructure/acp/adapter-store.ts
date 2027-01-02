import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readdir, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';

import { Logger } from '@nestjs/common';

import { AdapterDownloadFailedException } from './adapter-download-failed.exception.js';
import { downloadPackage, type NpmPackage } from './npm-package.js';

const TEMPORARY_PREFIX = '.download-';

export type AcpAdapter = Readonly<{
  package: NpmPackage;
  /** Все пакеты, которые адаптер загружает, включая зависимости зависимостей. */
  dependencies: readonly NpmPackage[];
}>;

/** Скачивает ACP-адаптер, когда он понадобился впервые. */
export class AdapterStore {
  private readonly logger = new Logger('Runtime');
  private readonly downloads = new Map<string, Promise<void>>();

  constructor(
    private readonly folder: string,
    private readonly registryUrl: string,
  ) {}

  /** Путь к программе адаптера. */
  public async provide(adapter: AcpAdapter): Promise<string> {
    const { name, version } = adapter.package;
    const versionsFolder = join(this.folder, name);
    const adapterFolder = join(versionsFolder, version);

    if (!existsSync(adapterFolder)) {
      const download =
        this.downloads.get(adapterFolder) ??
        this.download(adapter, versionsFolder, adapterFolder);
      this.downloads.set(adapterFolder, download);
      await download.finally(() => this.downloads.delete(adapterFolder));
    }
    return join(adapterFolder, 'node_modules', name, 'dist', 'index.js');
  }

  private async download(
    adapter: AcpAdapter,
    versionsFolder: string,
    adapterFolder: string,
  ): Promise<void> {
    const { name, version } = adapter.package;
    this.logger.log(`Downloading ${name} ${version}.`);

    try {
      await mkdir(versionsFolder, { recursive: true });
      const temporaryFolder = await mkdtemp(
        join(versionsFolder, TEMPORARY_PREFIX),
      );
      try {
        await Promise.all(
          [adapter.package, ...adapter.dependencies].map((item) =>
            downloadPackage(
              item,
              this.registryUrl,
              join(temporaryFolder, 'node_modules', item.name),
            ),
          ),
        );
        // Папка с номером версии появляется, только когда скачано всё.
        await rename(temporaryFolder, adapterFolder);
      } finally {
        await rm(temporaryFolder, { recursive: true, force: true });
      }
      await this.removeOtherVersions(versionsFolder, version);
    } catch (error) {
      // Тот же адаптер мог успеть скачать другой процесс Murr.
      if (existsSync(adapterFolder)) return;
      throw new AdapterDownloadFailedException(name, { cause: error });
    }
  }

  private async removeOtherVersions(
    versionsFolder: string,
    version: string,
  ): Promise<void> {
    const entries = await readdir(versionsFolder);
    await Promise.all(
      entries
        .filter(
          (entry) => entry !== version && !entry.startsWith(TEMPORARY_PREFIX),
        )
        .map((entry) =>
          rm(join(versionsFolder, entry), { recursive: true, force: true }),
        ),
    );
  }
}
