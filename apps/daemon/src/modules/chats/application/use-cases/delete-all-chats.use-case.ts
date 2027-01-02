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

  /**
   * Если бросает ошибку, чаты могли остаться: повторяйте, пока не получится.
   * Ключ машины удаляйте только после этого: без него повторить будет не по чему.
   */
  public async execute(): Promise<void> {
    this.store.deleteBackup();
    this.store.write(() => this.store.deleteAll());
    const closed = this.sessions.discardDeleted();
    this.store.eraseDeleted();
    await closed;
  }
}
