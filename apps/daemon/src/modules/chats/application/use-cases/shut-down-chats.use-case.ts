import { Injectable } from '@nestjs/common';

import { AgentSessions } from '../agent-sessions/index.js';

/**
 * Нужен перед каждой остановкой daemon, в том числе ради обновления. Сначала
 * закройте соединения клиентов, базу закрывайте после.
 */
@Injectable()
export class ShutDownChatsUseCase {
  constructor(private readonly sessions: AgentSessions) {}

  public async execute(): Promise<void> {
    await this.sessions.shutDown();
  }
}
