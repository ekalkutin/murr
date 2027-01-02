import { existsSync } from 'node:fs';
import {
  mkdir,
  mkdtemp,
  readdir,
  rename,
  rm,
  stat,
  utimes,
} from 'node:fs/promises';
import { join } from 'node:path';

import { Logger } from '@nestjs/common';

import type { AcpAdapter } from './acp-adapter.js';
import { AdapterDownloadFailedException } from './adapter-download-failed.exception.js';
import { flushToDisk } from './flush-to-disk.js';
import { downloadPackage } from './npm-package.js';

const TEMPORARY_PREFIX = '.download-';
const UNUSED_LIFETIME_MS = 30 * 24 * 60 * 60_000;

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
    const now = new Date();
    await utimes(adapterFolder, now, now);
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
      const cancellation = new AbortController();
      const downloads = [adapter.package, ...adapter.dependencies].map((item) =>
        downloadPackage(
          item,
          this.registryUrl,
          join(temporaryFolder, 'node_modules', item.name),
          cancellation.signal,
        ),
      );
      try {
        await Promise.all(downloads);
        // Папка с номером версии появляется, только когда всё скачано и
        // лежит на диске: дальше её содержимое не проверяем.
        await flushToDisk(temporaryFolder);
        await rename(temporaryFolder, adapterFolder);
      } finally {
        // Иначе остальные пакеты снова создали бы удалённую папку.
        cancellation.abort();
        await Promise.allSettled(downloads);
        await rm(temporaryFolder, { recursive: true, force: true });
      }
      await this.removeUnusedVersions(versionsFolder);
    } catch (error) {
      // Тот же адаптер мог успеть скачать другой процесс Murr.
      if (existsSync(adapterFolder)) return;
      throw new AdapterDownloadFailedException(name, { cause: error });
    }
  }

  /** Недавние не трогает: с ними может работать другой процесс Murr. */
  private async removeUnusedVersions(versionsFolder: string): Promise<void> {
    const entries = await readdir(versionsFolder);
    await Promise.all(
      entries
        .filter((entry) => !entry.startsWith(TEMPORARY_PREFIX))
        .map(async (entry) => {
          const folder = join(versionsFolder, entry);
          const { mtimeMs: usedAt } = await stat(folder);
          if (Date.now() - usedAt > UNUSED_LIFETIME_MS)
            await rm(folder, { recursive: true, force: true });
        }),
    );
  }
}
