import { MachinesErrorCode } from '@murr/contracts/server/machines';

import { DomainException } from '../../../../shared/kernel/index.js';

export class MachineKeyInvalid extends DomainException<MachinesErrorCode> {
  constructor() {
    super(
      'Machine key must be an Ed25519 public key',
      MachinesErrorCode.MachineKeyInvalid,
    );
  }
}
