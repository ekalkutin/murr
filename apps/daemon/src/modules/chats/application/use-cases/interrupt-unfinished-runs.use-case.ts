import { Injectable, Logger } from '@nestjs/common';

import { RunStatus } from '@murr/contracts/daemon/chats';

import { settleChat } from '../agent-sessions/index.js';
import { ChatStore } from '../ports/index.js';

/**
 * Нужен при запуске daemon, пока нет ни одной сессии, и только после
 * `DaemonLock.acquire()`: иначе прервал бы работу другого daemon. Сам работу не
 * продолжает.
 */
@Injectable()
export class InterruptUnfinishedRunsUseCase {
  private readonly logger = new Logger('Chats');

  constructor(private readonly store: ChatStore) {}

  public execute(): void {
    for (const chatId of this.store.listUnsettledChatIds())
      try {
        this.store.write(() =>
          settleChat(this.store, chatId, { status: RunStatus.Interrupted }),
        );
      } catch (error) {
        // Один испорченный чат не должен закрывать остальные.
        this.logger.error(`Could not interrupt chat ${chatId}`, error);
      }
  }
}
