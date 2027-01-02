import { LinksErrorCode } from '@murr/contracts/server/links';

import { TooManyRequestsException } from '../../../../shared/kernel/index.js';

export class TooManyDevices extends TooManyRequestsException<LinksErrorCode> {
  constructor() {
    super('Devices are added too often', LinksErrorCode.TooManyDevices);
  }
}
