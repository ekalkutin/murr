import { z } from 'zod';

const LIFETIME_MS = 60 * 60_000;
const TIMEOUT_MS = 5_000;

const packageSchema = z.object({ version: z.string() });

type KnownVersion = Readonly<{ version: string; readAt: number }>;

/** Последние версии CLI. В npm они выходят вместе с остальными сборками. */
export class LatestVersions {
  private readonly known = new Map<string, KnownVersion>();

  constructor(private readonly registryUrl: string) {}

  /** Без сети возвращает то, что узнал раньше, или `null`. */
  public async find(packageName: string): Promise<string | null> {
    const known = this.known.get(packageName);
    if (known && Date.now() - known.readAt < LIFETIME_MS) return known.version;

    try {
      const response = await fetch(
        `${this.registryUrl}/${packageName}/latest`,
        { signal: AbortSignal.timeout(TIMEOUT_MS) },
      );
      const { version } = packageSchema.parse(await response.json());
      this.known.set(packageName, { version, readAt: Date.now() });
      return version;
    } catch {
      return known?.version ?? null;
    }
  }
}
