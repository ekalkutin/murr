import { IdentityErrorCode } from '@murr/contracts/server/identity';

import { UnauthenticatedException } from '../../../../shared/kernel/index.js';

export class InvalidCredentials extends UnauthenticatedException<IdentityErrorCode> {
  constructor() {
    super(
      'Email or password is incorrect',
      IdentityErrorCode.InvalidCredentials,
    );
  }
}
