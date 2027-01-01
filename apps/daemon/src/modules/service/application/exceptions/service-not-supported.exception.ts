import { DaemonException } from '../../../../shared/daemon.exception.js';

export class ServiceNotSupported extends DaemonException {
  constructor() {
    super(
      'Starting with the system works only on Linux for now. Use "murr start".',
    );
  }
}
