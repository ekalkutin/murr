import { Injectable } from '@nestjs/common';

import type { AccountId } from '../../../../shared/kernel/index.js';
import { AccountRepository } from '../ports/index.js';
import { SessionEndings } from '../services/index.js';

@Injectable()
export class EndAllSessionsUseCase {
  constructor(
    private readonly accounts: AccountRepository,
    private readonly endings: SessionEndings,
  ) {}

  /** Вместе с тем, из которого об этом попросили. */
  public async execute(accountId: AccountId): Promise<void> {
    await this.endings.run({ accountId, sessionId: null }, () =>
      this.accounts.endSessionsBefore(accountId, new Date()),
    );
  }
}
