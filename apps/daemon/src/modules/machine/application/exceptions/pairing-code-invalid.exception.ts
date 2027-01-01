import { DaemonException } from '../../../../shared/daemon.exception.js';

export class PairingCodeInvalid extends DaemonException {
  constructor() {
    super('The pairing code is wrong, expired or already used. Get a new one.');
  }
}
