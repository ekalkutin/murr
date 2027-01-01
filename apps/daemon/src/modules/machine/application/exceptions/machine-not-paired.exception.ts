import { DaemonException } from '../../../../shared/daemon.exception.js';

export class MachineNotPaired extends DaemonException {
  constructor() {
    super('This machine is not paired. Run "murr pair <code>" first.');
  }
}
