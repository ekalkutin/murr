import type { Request } from 'express';

import type { AccountId, SessionId } from '../kernel/index.js';

export type AuthenticatedRequest = Request & {
  accountId?: AccountId;
  sessionId?: SessionId;
};
