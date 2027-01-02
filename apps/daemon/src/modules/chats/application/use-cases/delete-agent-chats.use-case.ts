import { Injectable } from '@nestjs/common';

import { AgentSessions } from '../agent-sessions/index.js';
import { ChatStore } from '../ports/index.js';

import { EraseDeletedChatsUseCase } from './erase-deleted-chats.use-case.js';

export type DeletionResult = Readonly<{
  /**
   * `false` — runtime не подтвердил, что завершил все процессы. Папку агента
   * тогда не удаляйте до следующего запуска daemon.
   */
  areProcessesEnded: boolean;
}>;

/** Только для агента, про которого сервер прямо сказал, что он удалён. */
@Injectable()
export class DeleteAgentChatsUseCase {
  constructor(
    private readonly store: ChatStore,
    private readonly sessions: AgentSessions,
    private readonly eraseDeletedChats: EraseDeletedChatsUseCase,
  ) {}

  /**
   * Чаты пропадают сразу, а завершается, когда они стёрты с диска. Если бросает
   * ошибку, чаты могли остаться: повторяйте, пока не получится.
   */
  public async execute(agentId: string): Promise<DeletionResult> {
    // Сначала копия: после сбоя посередине удалённые чаты остались бы в ней.
    const hasChats =
      this.store.listAgentChatIds(agentId).length > 0 ||
      this.store.hasUnerasedChats(agentId);
    if (hasChats) this.store.deleteBackup();
    this.store.write(() => this.store.deleteAgent(agentId));

    const [areProcessesEnded] = await Promise.all([
      this.sessions.discardDeleted(),
      this.eraseDeletedChats.execute(),
    ]);
    if (this.store.hasUnerasedChats(agentId))
      throw new Error(`Some chats of agent ${agentId} could not be erased`);
    return { areProcessesEnded };
  }
}
