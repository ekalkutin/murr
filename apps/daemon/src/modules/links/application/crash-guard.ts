import { Injectable, Logger } from '@nestjs/common';

import { CrashesStore } from './ports/index.js';

const CRASHES_LIMIT = 3;
const WINDOW_MS = 10 * 60_000;
const PAUSE_MS = 30 * 60_000;
/** Библиотека может упасть и тогда, когда закрывает последнюю связь. */
const CLOSING_MS = 2_000;

/**
 * Библиотека WebRTC работает внутри daemon и, упав, уносит с собой агентов. Если
 * браузер роняет её раз за разом, прямые связи на время выключаем.
 */
@Injectable()
export class CrashGuard {
  private readonly logger = new Logger('Links');
  private crashedAt: readonly number[] = [];
  private isStarted = false;
  private isMarked = false;
  private closing: NodeJS.Timeout | undefined;

  constructor(private readonly store: CrashesStore) {}

  /** Только для daemon: другие команды приняли бы его связь за падение. */
  public start(): void {
    if (this.isStarted) return;
    this.isStarted = true;
    const previous = this.store.load();
    this.crashedAt = previous?.crashedAt ?? [];
    if (!previous?.hasOpenLink) return;

    this.crashedAt = [...this.crashedAt, Date.now()].slice(-CRASHES_LIMIT);
    this.save();
    if (this.isTripped)
      this.logger.error(
        `Murr has crashed ${CRASHES_LIMIT} times with a direct connection open. There will be none for ${PAUSE_MS / 60_000} minutes, so that agents can work.`,
      );
    else this.logger.warn('Murr has crashed with a direct connection open');
  }

  /** Связи пока не открываем. */
  public get isTripped(): boolean {
    const first = this.crashedAt[0];
    const last = this.crashedAt.at(-1);
    if (!first || !last || this.crashedAt.length < CRASHES_LIMIT) return false;
    // Часы могли перевести назад, тогда разница отрицательная.
    const isWithin = (ms: number, limitMs: number) => ms >= 0 && ms <= limitMs;
    return (
      isWithin(last - first, WINDOW_MS) && isWithin(Date.now() - last, PAUSE_MS)
    );
  }

  /** Появилась связь. Вызывать до обращения к библиотеке. */
  public watch(): void {
    clearTimeout(this.closing);
    this.mark(true);
  }

  /** Связей не осталось. */
  public release(): void {
    clearTimeout(this.closing);
    this.closing = setTimeout(() => this.mark(false), CLOSING_MS).unref();
  }

  /** Daemon останавливают как обычно. */
  public stop(): void {
    clearTimeout(this.closing);
    this.mark(false);
  }

  private mark(isMarked: boolean): void {
    if (this.isMarked === isMarked) return;
    this.isMarked = isMarked;
    this.save();
  }

  private save(): void {
    try {
      this.store.save({
        hasOpenLink: this.isMarked,
        crashedAt: this.crashedAt,
      });
    } catch (error) {
      this.logger.warn(`Could not remember crashes: ${error}`);
    }
  }
}
