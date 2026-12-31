import { IdentityErrorCode } from '@murr/contracts/server/identity';

import { ConflictException } from '../../../../shared/kernel/index.js';

export class EmailAlreadyTaken extends ConflictException<IdentityErrorCode> {
  constructor() {
    super('Email is already taken', IdentityErrorCode.EmailAlreadyTaken);
  }
}
