import { Injectable } from '@nestjs/common';

import { AgentSessions } from '../agent-sessions/index.js';
import { ChatStore } from '../ports/index.js';

/** Только для агента, про которого сервер прямо сказал, что он удалён. */
@Injectable()
export class DeleteAgentChatsUseCase {
  constructor(
    private readonly store: ChatStore,
    private readonly sessions: AgentSessions,
  ) {}

  /**
   * Если бросает ошибку, чаты могли остаться: повторяйте, пока не получится.
   * Папку агента удаляйте только после этого, раньше в неё могут писать процессы.
   */
  public async execute(agentId: string): Promise<void> {
    // Сначала копия: после сбоя посередине удалённые чаты остались бы в ней.
    if (this.store.listAgentChatIds(agentId).length) this.store.deleteBackup();
    this.store.write(() => this.store.deleteAgent(agentId));
    const closed = this.sessions.discardDeleted();
    this.store.eraseDeleted();
    await closed;
  }
}
