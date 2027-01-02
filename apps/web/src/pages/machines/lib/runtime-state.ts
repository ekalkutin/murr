import {
  RuntimeStatus,
  type RuntimeDto,
} from '@murr/contracts/server/machines';

import { RUNTIME_COMMANDS } from './runtime-commands';

/** What the row says and which command helps, the keys are messages. */
export const runtimeState = ({ kind, status }: RuntimeDto) => {
  const { installCommand, signInCommand, updateCommand } =
    RUNTIME_COMMANDS[kind];

  switch (status) {
    case RuntimeStatus.Ready:
      return { text: 'runtimeReady' } as const;
    case RuntimeStatus.NotInstalled:
      return {
        fix: { label: 'install', command: installCommand },
      } as const;
    case RuntimeStatus.Outdated:
      return {
        text: 'runtimeOutdated',
        needsAttention: true,
        fix: { label: 'update', command: updateCommand },
      } as const;
    case RuntimeStatus.SignedOut:
      return {
        text: 'runtimeSignedOut',
        needsAttention: true,
        fix: { label: 'signIn', command: signInCommand },
      } as const;
    case RuntimeStatus.Failed:
      return { text: 'runtimeFailed', needsAttention: true } as const;
  }
};
