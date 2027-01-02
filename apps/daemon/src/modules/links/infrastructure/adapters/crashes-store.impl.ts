import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { z } from 'zod';

import {
  CrashesStore,
  type LinkCrashes,
} from '../../application/ports/index.js';

const crashesFileSchema = z.object({
  hasOpenLink: z.boolean(),
  crashedAt: z.array(z.number()),
  bootId: z.string().nullable(),
});

/** У каждого запуска системы свой. */
const readBootId = (): string | null => {
  try {
    return readFileSync('/proc/sys/kernel/random/boot_id', 'utf8').trim();
  } catch {
    return null;
  }
};

export class CrashesStoreImpl extends CrashesStore {
  private readonly path: string;

  constructor(
    private readonly directory: string,
    private readonly bootId = readBootId,
  ) {
    super();
    this.path = join(directory, 'link-crashes.json');
  }

  public override load(): LinkCrashes | null {
    try {
      const { hasOpenLink, crashedAt, bootId } = crashesFileSchema.parse(
        JSON.parse(readFileSync(this.path, 'utf8')),
      );
      // После перезагрузки отметка осталась от выключения, а не от падения.
      return {
        hasOpenLink: hasOpenLink && bootId === this.bootId(),
        crashedAt,
      };
    } catch {
      return null;
    }
  }

  public override save(crashes: LinkCrashes): void {
    const temporaryPath = `${this.path}.${process.pid}.tmp`;
    mkdirSync(this.directory, { recursive: true, mode: 0o700 });
    writeFileSync(
      temporaryPath,
      JSON.stringify({ ...crashes, bootId: this.bootId() }),
    );
    renameSync(temporaryPath, this.path);
  }
}
