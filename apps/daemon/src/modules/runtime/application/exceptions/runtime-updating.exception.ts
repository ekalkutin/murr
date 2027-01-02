import type { RuntimeKind } from '@murr/contracts/server/machines';

import { DaemonException } from '../../../../shared/daemon.exception.js';

export class RuntimeUpdatingException extends DaemonException {
  constructor(kind: RuntimeKind) {
    super(`${kind} is being updated. Try again when the update is finished.`);
  }
}
