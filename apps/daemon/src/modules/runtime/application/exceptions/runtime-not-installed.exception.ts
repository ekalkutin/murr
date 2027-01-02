import type { RuntimeKind } from '@murr/contracts/server/machines';

import { DaemonException } from '../../../../shared/daemon.exception.js';

export class RuntimeNotInstalledException extends DaemonException {
  constructor(kind: RuntimeKind) {
    super(`${kind} is not installed on this machine.`);
  }
}
