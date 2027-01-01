import { DaemonException } from '../../../../shared/daemon.exception.js';

export class DaemonAlreadyRunning extends DaemonException {
  constructor() {
    super('Murr is already running on this computer.');
  }
}
