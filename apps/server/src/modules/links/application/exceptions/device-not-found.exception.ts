import { LinksErrorCode } from '@murr/contracts/server/links';

import { NotFoundException } from '../../../../shared/kernel/index.js';

export class DeviceNotFound extends NotFoundException<LinksErrorCode> {
  constructor() {
    super('Device is not found', LinksErrorCode.DeviceNotFound);
  }
}
