import { DaemonException } from '../../../../shared/daemon.exception.js';

export class PairingFailed extends DaemonException {
  constructor(reason: string, options?: ErrorOptions) {
    super(`Could not pair this machine: ${reason}.`, options);
  }
}
