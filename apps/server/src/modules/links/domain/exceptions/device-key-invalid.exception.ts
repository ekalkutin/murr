import { LinksErrorCode } from '@murr/contracts/server/links';

import { DomainException } from '../../../../shared/kernel/index.js';

export class DeviceKeyInvalid extends DomainException<LinksErrorCode> {
  constructor() {
    super(
      'Device key must be a P-256 public key',
      LinksErrorCode.DeviceKeyInvalid,
    );
  }
}
