import { Logger } from '@nestjs/common';

import { ChatsNotSaved } from '../ports/index.js';

const MIN_DELAY_MS = 200;
const MAX_DELAY_MS = 5000;
/** Столько раз пробуем записать то, что хранилище отвергает без понятной причины. */
const MAX_ATTEMPTS = 5;

type Work = Readonly<{
  save: () => void;
  isRequired: boolean;
  resolve: () => void;
}>;

/**
 * Записывает по порядку. Что не удалось записать, держит в памяти и повторяет,
 * а следующее ждёт своей очереди.
 */
export class SaveQueue {
  private readonly logger = new Logger('Chats');
  private readonly works: Work[] = [];
  private timer: NodeJS.Timeout | null = null;
  private isSaving = false;
  private attempts = 0;
  private empty = Promise.withResolvers<void>();

  /** `onFailure` вызывается при каждой неудаче. */
  constructor(private readonly onFailure: (error: unknown) => void) {}

  /**
   * Если ждать нечего, записывает сразу. Завершается, когда записано.
   * Обязательное повторяет, пока не запишет.
   */
  public add(
    save: () => void,
    { isRequired } = { isRequired: false },
  ): Promise<void> {
    const { promise, resolve } = Promise.withResolvers<void>();
    this.works.push({ save, isRequired, resolve });
    if (this.works.length === 1) this.retry();
    return promise;
  }

  /** Возвращает, всё ли записано. */
  public retry(): boolean {
    if (this.isSaving) return false;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;

    this.isSaving = true;
    while (this.works[0] && this.trySave(this.works[0])) {
      this.works.shift()?.resolve();
      this.attempts = 0;
    }
    this.isSaving = false;

    if (this.works.length) {
      this.scheduleRetry();
      return false;
    }
    this.empty.resolve();
    this.empty = Promise.withResolvers();
    return true;
  }

  public get isEmpty(): boolean {
    return this.works.length === 0;
  }

  public async whenEmpty(): Promise<void> {
    if (this.works.length) await this.empty.promise;
  }

  /** Забывает всё, что не записано. */
  public clear(): void {
    for (const { resolve } of this.works.splice(0)) resolve();
    this.retry();
  }

  /** Возвращает `true`, если запись больше не нужна. */
  private trySave({ save, isRequired }: Work): boolean {
    try {
      save();
      return true;
    } catch (error) {
      this.attempts += 1;
      if (this.attempts === 1)
        this.logger.error('Could not save a chat, trying again', error);
      this.onFailure(error);

      const canRetry = isRequired || error instanceof ChatsNotSaved;
      if (canRetry || this.attempts < MAX_ATTEMPTS) return false;
      this.logger.error('Gave up saving a change of a chat', error);
      return true;
    }
  }

  private scheduleRetry(): void {
    const delay = Math.min(MIN_DELAY_MS * 2 ** this.attempts, MAX_DELAY_MS);
    this.timer = setTimeout(() => this.retry(), delay);
    this.timer.unref();
  }
}
