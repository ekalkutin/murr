import { MachinesErrorCode } from '@murr/contracts/server/machines';

import { NotFoundException } from '../../../../shared/kernel/index.js';

export class MachineNotFound extends NotFoundException<MachinesErrorCode> {
  constructor() {
    super('Machine is not found', MachinesErrorCode.MachineNotFound);
  }
}
