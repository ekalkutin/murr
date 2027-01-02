import { DaemonException } from '../../../../shared/daemon.exception.js';
import { redact } from '../../../../shared/program-output.js';

export class RuntimeLockFailedException extends DaemonException {
  constructor(path: string, cause: unknown) {
    const reason = cause instanceof Error ? cause.message : String(cause);

    super(
      redact(
        `Murr could not lock ${path}: ${reason}. Check that your user may write to this file and its folder.`,
      ),
      { cause },
    );
  }
}
