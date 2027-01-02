import { DaemonException } from '../../../../shared/daemon.exception.js';

export class MurrBuiltFromSource extends DaemonException {
  constructor() {
    super('This Murr was built from source, update the source instead.');
  }
}
