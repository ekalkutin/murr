import { Injectable } from '@nestjs/common';

import { AgentSessions } from '../agent-sessions/index.js';

import { EraseDeletedChatsUseCase } from './erase-deleted-chats.use-case.js';
import { StartChatsUseCase } from './start-chats.use-case.js';

/**
 * Нужен перед тем, как закрыть базу. Сначала закройте соединения клиентов.
 */
@Injectable()
export class ShutDownChatsUseCase {
  constructor(
    private readonly startChats: StartChatsUseCase,
    private readonly sessions: AgentSessions,
    private readonly eraseDeletedChats: EraseDeletedChatsUseCase,
  ) {}

  /** Записывает всё, что успели агенты, и прерывает их работу. */
  public async execute(): Promise<void> {
    this.stopBackground();
    await this.sessions.shutDown();
  }

  /** Чаты сейчас удалят: записывать нечего. */
  public async discard(): Promise<void> {
    this.stopBackground();
    await this.sessions.discardAll();
  }

  private stopBackground(): void {
    this.startChats.stop();
    this.eraseDeletedChats.stop();
  }
}
