import { Injectable } from '@nestjs/common';

import {
  UnitOfWork,
  type AccountId,
  type SessionId,
} from '../../../../shared/kernel/index.js';

export type SessionEnding = Readonly<{
  accountId: AccountId;
  /** `null`, если заканчиваются все входы аккаунта. */
  sessionId: SessionId | null;
}>;

/** То, что живёт, пока жив вход. */
export type SessionEndingListener = Readonly<{
  /** В той же транзакции: вход не закончится без этого. */
  ending: (ending: SessionEnding) => Promise<void>;
  /** Когда всё уже сохранено. */
  ended: (ending: SessionEnding) => Promise<void>;
}>;

@Injectable()
export class SessionEndings {
  private readonly listeners: SessionEndingListener[] = [];

  constructor(private readonly unitOfWork: UnitOfWork) {}

  public listen(listener: SessionEndingListener): void {
    this.listeners.push(listener);
  }

  public async run<T>(
    ending: SessionEnding,
    end: () => Promise<T>,
  ): Promise<T> {
    const result = await this.unitOfWork.run(async () => {
      const value = await end();
      for (const listener of this.listeners) await listener.ending(ending);
      return value;
    });
    for (const listener of this.listeners) await listener.ended(ending);
    return result;
  }
}
