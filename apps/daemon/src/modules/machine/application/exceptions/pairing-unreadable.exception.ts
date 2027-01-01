import { DaemonException } from '../../../../shared/daemon.exception.js';

export class PairingUnreadable extends DaemonException {
  constructor(path: string, options?: ErrorOptions) {
    super(
      `The pairing in ${path} is damaged. Run "murr pair <code> --replace" to pair again.`,
      options,
    );
  }
}
