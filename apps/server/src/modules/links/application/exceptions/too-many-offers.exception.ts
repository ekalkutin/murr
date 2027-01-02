import { LinksErrorCode } from '@murr/contracts/server/links';

import { ConflictException } from '../../../../shared/kernel/index.js';

export class TooManyOffers extends ConflictException<LinksErrorCode> {
  constructor() {
    super('Too many links are being opened', LinksErrorCode.TooManyOffers);
  }
}
