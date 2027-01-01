import { DaemonException } from '../../../../shared/daemon.exception.js';

export class ServiceFailed extends DaemonException {
  constructor(reason: string, options?: ErrorOptions) {
    super(`Could not set up the service: ${reason}`, options);
  }
}
