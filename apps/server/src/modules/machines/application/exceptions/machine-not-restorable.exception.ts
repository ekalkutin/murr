import { MachinesErrorCode } from '@murr/contracts/server/machines';

import { ConflictException } from '../../../../shared/kernel/index.js';

export class MachineNotRestorable extends ConflictException<MachinesErrorCode> {
  constructor() {
    super('Machine cannot be restored', MachinesErrorCode.MachineNotRestorable);
  }
}
