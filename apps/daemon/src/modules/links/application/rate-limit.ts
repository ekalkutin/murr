/** Пропускает `burst` событий разом и дальше `perSecond` в секунду. */
export class RateLimit {
  private tokens: number;
  private updatedAt = performance.now();

  constructor(
    private readonly perSecond: number,
    private readonly burst: number,
  ) {
    this.tokens = burst;
  }

  /** Возвращает `false`, если событий слишком много. */
  public take(): boolean {
    const now = performance.now();
    const earned = ((now - this.updatedAt) / 1000) * this.perSecond;
    this.tokens = Math.min(this.burst, this.tokens + earned);
    this.updatedAt = now;
    if (this.tokens < 1) return false;
    this.tokens--;
    return true;
  }
}
