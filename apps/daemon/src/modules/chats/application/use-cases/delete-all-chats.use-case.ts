import { Injectable } from '@nestjs/common';

import { AgentSessions } from '../agent-sessions/index.js';
import { ChatStore } from '../ports/index.js';

/** Только для машины, про которую сервер прямо сказал, что её отвязали. */
@Injectable()
export class DeleteAllChatsUseCase {
  constructor(
    private readonly store: ChatStore,
    private readonly sessions: AgentSessions,
  ) {}

  public async execute(): Promise<void> {
    const closing = this.sessions.closeAll();
    this.store.write(() => this.store.deleteAll());
    this.store.eraseDeleted();
    await closing;
  }
}
