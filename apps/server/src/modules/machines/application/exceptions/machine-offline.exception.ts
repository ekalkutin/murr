import { MachinesErrorCode } from '@murr/contracts/server/machines';

import { ConflictException } from '../../../../shared/kernel/index.js';

export class MachineOffline extends ConflictException<MachinesErrorCode> {
  constructor() {
    super('Machine is offline', MachinesErrorCode.MachineOffline);
  }
}
