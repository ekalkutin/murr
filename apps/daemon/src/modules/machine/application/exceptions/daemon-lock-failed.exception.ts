import { DaemonException } from '../../../../shared/daemon.exception.js';

export class DaemonLockFailed extends DaemonException {
  constructor(path: string, cause: unknown) {
    const reason = cause instanceof Error ? cause.message : String(cause);
    super(
      `Could not lock ${path}: ${reason}. Check that the disk has free space and that you can write to this file. If Murr was started with sudo, stop it first, then delete the file and start Murr again.`,
      { cause },
    );
  }
}
