type Bucket = { tokens: number; countedAt: number };

type Options = Readonly<{
  /** Столько раз подряд можно без ожидания. */
  capacity: number;
  /** За это время возвращается одна попытка. */
  refillMs: number;
}>;

const KEYS_BEFORE_CLEANUP = 10_000;

/** Ограничивает частоту по ключу. Хранится в памяти: сервер у нас один. */
export class TokenBuckets {
  private readonly buckets = new Map<string, Bucket>();
  private cleanupAt = KEYS_BEFORE_CLEANUP;

  constructor(private readonly options: Options) {}

  /** Возвращает, сколько миллисекунд ждать, или `0`, если попытка засчитана. */
  public take(key: string): number {
    const bucket = this.count(key);
    if (bucket.tokens < 1)
      return Math.ceil((1 - bucket.tokens) * this.options.refillMs);

    this.buckets.set(key, { ...bucket, tokens: bucket.tokens - 1 });
    if (this.buckets.size > this.cleanupAt) this.cleanUp();
    return 0;
  }

  public giveBack(key: string): void {
    const { tokens, countedAt } = this.count(key);
    this.buckets.set(key, {
      tokens: Math.min(tokens + 1, this.options.capacity),
      countedAt,
    });
  }

  private count(key: string): Bucket {
    const { capacity, refillMs } = this.options;
    const now = performance.now();
    const bucket = this.buckets.get(key);
    if (!bucket) return { tokens: capacity, countedAt: now };

    const refilled = (now - bucket.countedAt) / refillMs;
    return {
      tokens: Math.min(bucket.tokens + refilled, capacity),
      countedAt: now,
    };
  }

  private cleanUp(): void {
    for (const key of this.buckets.keys())
      if (this.count(key).tokens >= this.options.capacity)
        this.buckets.delete(key);
    this.cleanupAt = Math.max(KEYS_BEFORE_CLEANUP, this.buckets.size * 2);
  }
}
