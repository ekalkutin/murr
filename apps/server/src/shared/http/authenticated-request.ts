import type { Request } from 'express';

import type { AccountId } from '../kernel/index.js';

export type AuthenticatedRequest = Request & { accountId?: AccountId };
