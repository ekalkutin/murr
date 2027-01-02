import { DaemonException } from '../../../../shared/daemon.exception.js';

export class MachineNotRestored extends DaemonException {
  constructor(name: string, reason: string) {
    super(
      `"${name}" cannot be brought back: ${reason}. Add --replace to pair this machine anew, its chats here will be deleted.`,
    );
  }
}
