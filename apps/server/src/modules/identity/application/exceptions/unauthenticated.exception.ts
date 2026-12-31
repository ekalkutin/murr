import { IdentityErrorCode } from '@murr/contracts/server/identity';

import { UnauthenticatedException } from '../../../../shared/kernel/index.js';

export class Unauthenticated extends UnauthenticatedException<IdentityErrorCode> {
  constructor() {
    super('Sign in to continue', IdentityErrorCode.Unauthenticated);
  }
}
