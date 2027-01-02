import { IdentityErrorCode } from '@murr/contracts/server/identity';

import { UnauthenticatedException } from '../../../../shared/kernel/index.js';

export class SessionEnded extends UnauthenticatedException<IdentityErrorCode> {
  constructor() {
    super(
      'Session was ended on another device',
      IdentityErrorCode.SessionEnded,
    );
  }
}
