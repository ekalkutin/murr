import { LinksErrorCode } from '@murr/contracts/server/links';

import { ConflictException } from '../../../../shared/kernel/index.js';

export class MachineNotAnswering extends ConflictException<LinksErrorCode> {
  constructor() {
    super('Machine does not answer', LinksErrorCode.MachineNotAnswering);
  }
}
