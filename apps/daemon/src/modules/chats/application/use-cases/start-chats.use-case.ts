import { Injectable, Logger } from '@nestjs/common';

import { RunStatus } from '@murr/contracts/daemon/chats';

import { settleChat } from '../agent-sessions/index.js';
import { ChatsNotSaved, ChatStore } from '../ports/index.js';

import { EraseDeletedChatsUseCase } from './erase-deleted-chats.use-case.js';

const RETRY_MS = 1000;

/**
 * Нужен после каждого открытия базы. Прерывает работу, которую не закончил
 * прошлый запуск, сам её не продолжает.
 */
@Injectable()
export class StartChatsUseCase {
  private readonly logger = new Logger('Chats');
  private isStarted = false;
  private readonly stopping = new AbortController();

  constructor(
    private readonly store: ChatStore,
    private readonly eraseDeletedChats: EraseDeletedChatsUseCase,
  ) {}

  /** До этого клиентов не принимаем: они увидели бы работу, которой уже нет. */
  public get isReady(): boolean {
    return this.isStarted;
  }

  /**
   * Повторяет, пока не запишет. Бросает ошибку, если база повреждена или запуск
   * отменили.
   */
  public async execute(): Promise<void> {
    while (!this.tryStart()) {
      await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
      this.stopping.signal.throwIfAborted();
    }

    this.isStarted = true;
    this.eraseDeletedChats
      .execute()
      .catch((error) => this.logger.error('Could not erase chats', error));
  }

  /** После этого базу можно закрыть. */
  public stop(): void {
    this.stopping.abort();
  }

  private tryStart(): boolean {
    try {
      for (const chatId of this.store.listUnsettledChatIds())
        this.interrupt(chatId);
      return true;
    } catch (error) {
      if (!(error instanceof ChatsNotSaved)) throw error;
      this.logger.warn(`Could not start chats yet: ${error.message}`);
      return false;
    }
  }

  private interrupt(chatId: string): void {
    try {
      this.store.write(() =>
        settleChat(this.store, chatId, { status: RunStatus.Interrupted }),
      );
    } catch (error) {
      if (error instanceof ChatsNotSaved) throw error;
      // Один испорченный чат не должен закрывать остальные.
      this.logger.error(`Could not interrupt chat ${chatId}`, error);
    }
  }
}
