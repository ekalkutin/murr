import { Injectable } from '@nestjs/common';

import { AgentSessions } from '../agent-sessions/index.js';

import { EraseDeletedChatsUseCase } from './erase-deleted-chats.use-case.js';

/**
 * Нужен перед каждой остановкой daemon, в том числе ради обновления. Сначала
 * закройте соединения клиентов, базу закрывайте после.
 */
@Injectable()
export class ShutDownChatsUseCase {
  constructor(
    private readonly sessions: AgentSessions,
    private readonly eraseDeletedChats: EraseDeletedChatsUseCase,
  ) {}

  public async execute(): Promise<void> {
    this.eraseDeletedChats.stop();
    await this.sessions.shutDown();
  }
}
