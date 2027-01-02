import { MachinesErrorCode } from '@murr/contracts/server/machines';

import { ConflictException } from '../../../../shared/kernel/index.js';

export class MachineOfAnotherAccount extends ConflictException<MachinesErrorCode> {
  constructor() {
    super(
      'Machine was paired with another account',
      MachinesErrorCode.MachineOfAnotherAccount,
    );
  }
}
