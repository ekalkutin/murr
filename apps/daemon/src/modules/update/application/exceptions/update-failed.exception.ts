import { DaemonException } from '../../../../shared/daemon.exception.js';

export class UpdateFailed extends DaemonException {
  constructor(options?: ErrorOptions) {
    super('Could not update Murr.', options);
  }
}
