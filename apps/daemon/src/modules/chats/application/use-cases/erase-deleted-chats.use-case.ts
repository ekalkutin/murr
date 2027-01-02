import { Injectable, Logger } from '@nestjs/common';

import { ChatsNotSaved, ChatStore } from '../ports/index.js';

const RETRY_MS = 5000;

/** Стирает удалённые чаты по частям, чтобы большая история не остановила daemon. */
@Injectable()
export class EraseDeletedChatsUseCase {
  private readonly logger = new Logger('Chats');
  private latest: Promise<unknown> = Promise.resolve();
  private isStopped = false;

  constructor(private readonly store: ChatStore) {}

  /** Завершается, когда с диска стёрто всё, что удалили до вызова. */
  public async execute(): Promise<void> {
    const erased = this.latest.then(() => this.erase());
    this.latest = erased.catch(() => {});
    await erased;
  }

  /** После этого базу можно закрыть. Остальное сотрёт следующий запуск. */
  public stop(): void {
    this.isStopped = true;
  }

  private async erase(): Promise<void> {
    while (!this.isStopped) {
      try {
        if (this.store.eraseDeleted()) {
          await new Promise(setImmediate);
          continue;
        }
        if (this.store.truncateLog()) return;
      } catch (error) {
        if (!(error instanceof ChatsNotSaved)) throw error;
        this.logger.warn(`Could not erase deleted chats: ${error.message}`);
      }
      await new Promise((resolve) => setTimeout(resolve, RETRY_MS).unref());
    }
    throw new Error('The daemon has stopped before it erased deleted chats');
  }
}
