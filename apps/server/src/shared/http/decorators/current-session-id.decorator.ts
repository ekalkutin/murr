import { createParamDecorator, type ExecutionContext } from '@nestjs/common';

import type { SessionId } from '../../kernel/index.js';
import type { AuthenticatedRequest } from '../authenticated-request.js';

export const CurrentSessionId = createParamDecorator(
  (_: unknown, context: ExecutionContext): SessionId => {
    const { sessionId } = context
      .switchToHttp()
      .getRequest<AuthenticatedRequest>();
    if (!sessionId)
      throw new Error('CurrentSessionId is unavailable on public routes');

    return sessionId;
  },
);
