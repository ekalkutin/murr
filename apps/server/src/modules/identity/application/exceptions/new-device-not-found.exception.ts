import { IdentityErrorCode } from '@murr/contracts/server/identity';

import { NotFoundException } from '../../../../shared/kernel/index.js';

export class NewDeviceNotFound extends NotFoundException<IdentityErrorCode> {
  constructor() {
    super('New device is not found', IdentityErrorCode.NewDeviceNotFound);
  }
}
