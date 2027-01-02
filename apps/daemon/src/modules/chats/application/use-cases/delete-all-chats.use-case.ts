import { Injectable } from '@nestjs/common';

import { AgentSessions } from '../agent-sessions/index.js';
import { ChatStore } from '../ports/index.js';

import type { DeletionResult } from './delete-agent-chats.use-case.js';
import { EraseDeletedChatsUseCase } from './erase-deleted-chats.use-case.js';

/** Только для машины, про которую сервер прямо сказал, что её отвязали. */
@Injectable()
export class DeleteAllChatsUseCase {
  constructor(
    private readonly store: ChatStore,
    private readonly sessions: AgentSessions,
    private readonly eraseDeletedChats: EraseDeletedChatsUseCase,
  ) {}

  /**
   * Чаты пропадают сразу, а завершается, когда они стёрты с диска. Если бросает
   * ошибку, чаты могли остаться: повторяйте, пока не получится. Ключ машины
   * удаляйте только после этого: без него повторить будет не по чему.
   *
   * После новой привязки вызовите `StartChatsUseCase`: до этого новых чатов не
   * создать.
   */
  public async execute(): Promise<DeletionResult> {
    this.store.deleteBackup();
    this.store.write(() => this.store.deleteAll());

    const [areProcessesEnded] = await Promise.all([
      this.sessions.discardDeleted(),
      this.eraseDeletedChats.execute(),
    ]);
    return { areProcessesEnded };
  }
}
