import { createParamDecorator, type ExecutionContext } from '@nestjs/common';

import type { AccountId } from '../../kernel/index.js';
import type { AuthenticatedRequest } from '../authenticated-request.js';

export const CurrentAccountId = createParamDecorator(
  (_: unknown, context: ExecutionContext): AccountId => {
    const { accountId } = context
      .switchToHttp()
      .getRequest<AuthenticatedRequest>();
    if (!accountId)
      throw new Error('CurrentAccountId is unavailable on public routes');

    return accountId;
  },
);
