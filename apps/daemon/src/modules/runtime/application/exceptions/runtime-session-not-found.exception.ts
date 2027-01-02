import { DaemonException } from '../../../../shared/daemon.exception.js';

export class RuntimeSessionNotFoundException extends DaemonException {
  constructor(sessionId: string, options?: ErrorOptions) {
    super(`The runtime has no session ${sessionId}`, options);
  }
}
