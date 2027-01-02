import {
  RuntimeStatus,
  RuntimeUpdateStatus,
  type RuntimeDto,
} from '@murr/contracts/server/machines';

import { RUNTIME_COMMANDS, updateCommandFor } from './runtime-commands';

/** What the row says and offers, the texts are keys of messages. */
export const runtimeState = ({
  kind,
  status,
  version,
  availableVersion,
  updateStatus,
}: RuntimeDto) => {
  const { installCommand, signInCommand } = RUNTIME_COMMANDS[kind];
  const install = {
    label: 'install',
    progress: 'installing',
    failure: 'installFailed',
    command: installCommand,
  } as const;
  const update = {
    label: 'update',
    progress: 'updating',
    failure: 'updateFailed',
    command: updateCommandFor(kind, version),
  } as const;

  switch (status) {
    case RuntimeStatus.Ready:
      return {
        text: 'runtimeReady',
        update: availableVersion ? update : undefined,
      } as const;
    case RuntimeStatus.NotInstalled:
      return { update: install } as const;
    case RuntimeStatus.Outdated:
      return {
        text: 'runtimeOutdated',
        needsAttention: true,
        update,
      } as const;
    case RuntimeStatus.SignedOut:
      return {
        text: 'runtimeSignedOut',
        needsAttention: true,
        update:
          availableVersion || updateStatus === RuntimeUpdateStatus.Failed
            ? update
            : undefined,
        signInCommand,
      } as const;
    case RuntimeStatus.Failed:
      return { text: 'runtimeFailed', needsAttention: true, update } as const;
  }
};
