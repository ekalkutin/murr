import { MachinesErrorCode } from '@murr/contracts/server/machines';

import { ConflictException } from '../../../../shared/kernel/index.js';

export class MachineAlreadyPaired extends ConflictException<MachinesErrorCode> {
  constructor() {
    super('Machine is already paired', MachinesErrorCode.MachineAlreadyPaired);
  }
}
