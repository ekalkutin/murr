import type { RuntimeKind } from '@murr/contracts/server/machines';

import { DaemonException } from '../../../../shared/daemon.exception.js';

export class AdapterNotInstalledException extends DaemonException {
  constructor(kind: RuntimeKind) {
    super(`The ACP adapter for ${kind} is not installed on this machine.`);
  }
}
