import {
  RuntimeStatus,
  type RuntimeKind,
} from '@murr/contracts/server/machines';

import { DaemonException } from '../../../../shared/daemon.exception.js';

type NotReadyStatus = Exclude<RuntimeStatus, typeof RuntimeStatus.Ready>;

const REASONS: Record<NotReadyStatus, string> = {
  [RuntimeStatus.NotInstalled]: 'is not installed on this machine',
  [RuntimeStatus.Outdated]: 'is too old, update it',
  [RuntimeStatus.SignedOut]: 'is not signed in with a subscription',
  [RuntimeStatus.Failed]: 'could not be checked',
};

export class RuntimeNotReadyException extends DaemonException {
  constructor(
    kind: RuntimeKind,
    public readonly status: NotReadyStatus,
    options?: ErrorOptions,
  ) {
    const details =
      options?.cause instanceof Error ? `: ${options.cause.message}` : '.';

    super(`${kind} ${REASONS[status]}${details}`, options);
  }
}
