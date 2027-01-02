import { Injectable } from '@nestjs/common';

import { QuestionFormStatus, RunStatus } from '@murr/contracts/daemon/chats';

import {
  closeForms,
  closeRun,
  giveUpDelivery,
} from '../agent-sessions/index.js';
import { ChatStore } from '../ports/index.js';

/** Нужен при запуске daemon, пока нет ни одной сессии. Сам работу не продолжает. */
@Injectable()
export class InterruptUnfinishedRunsUseCase {
  constructor(private readonly store: ChatStore) {}

  public execute(): void {
    this.store.write(() => {
      giveUpDelivery(this.store, this.store.listPendingMessages());
      for (const chat of this.store.listWorkingChats())
        closeRun(this.store, chat.latestRun, { status: RunStatus.Interrupted });
      closeForms(
        this.store,
        this.store.listPendingForms(),
        QuestionFormStatus.Expired,
      );
    });
  }
}
