import { MachinesErrorCode } from '@murr/contracts/server/machines';

import { NotFoundException } from '../../../../shared/kernel/index.js';

export class PairingCodeInvalid extends NotFoundException<MachinesErrorCode> {
  constructor() {
    super(
      'Pairing code is unknown, expired or already used',
      MachinesErrorCode.PairingCodeInvalid,
    );
  }
}
