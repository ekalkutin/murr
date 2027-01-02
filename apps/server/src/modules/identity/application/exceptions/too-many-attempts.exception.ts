import { IdentityErrorCode } from '@murr/contracts/server/identity';

import { TooManyRequestsException } from '../../../../shared/kernel/index.js';

export class TooManyAttempts extends TooManyRequestsException<IdentityErrorCode> {
  constructor(waitMs: number) {
    super('Too many attempts to sign in', IdentityErrorCode.TooManyAttempts, {
      params: { minutes: Math.ceil(waitMs / 60_000) },
    });
  }
}
