import { DaemonException } from '../../../../shared/daemon.exception.js';

export class ReleaseUnavailable extends DaemonException {
  constructor(options?: ErrorOptions) {
    super('Could not find out the latest version of Murr.', options);
  }
}
