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

  public async execute(agentId: string): Promise<void> {
    const closing = this.sessions.close(this.store.listAgentChatIds(agentId));
    this.store.write(() => this.store.deleteAgent(agentId));
    this.store.eraseDeleted();
    await closing;
  }
}
