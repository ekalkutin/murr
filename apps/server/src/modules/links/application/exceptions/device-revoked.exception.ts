import { LinksErrorCode } from '@murr/contracts/server/links';

import { ConflictException } from '../../../../shared/kernel/index.js';

export class DeviceRevoked extends ConflictException<LinksErrorCode> {
  constructor() {
    super('Device has been revoked', LinksErrorCode.DeviceRevoked);
  }
}
