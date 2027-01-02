import { DaemonException } from '../../../../shared/daemon.exception.js';

export class RuntimeSessionFailedException extends DaemonException {
  constructor(reason: string, options?: ErrorOptions) {
    super(`The runtime session failed: ${reason}`, options);
  }
}
