import { DaemonException } from '../../../../shared/daemon.exception.js';

export class AgentNotHere extends DaemonException {
  constructor() {
    super('This agent does not work on this machine now');
  }
}
