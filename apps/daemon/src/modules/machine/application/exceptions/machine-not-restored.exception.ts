import { DaemonException } from '../../../../shared/daemon.exception.js';
import type { Machine } from '../../domain/entities/index.js';

import { RestorationRefusal } from './restoration-refused.exception.js';

export class MachineNotRestored extends DaemonException {
  constructor(machine: Machine, refusal: RestorationRefusal, chats: string) {
    super(
      `"${machine.name}" cannot be brought back: ${reasonOf(machine, refusal)}. Nothing has changed here. To pair this machine anew, add --replace, its chats here will be deleted. To keep a copy of them, stop Murr and copy ${chats} first, with ${chats}-wal if there is one.`,
    );
  }
}

const reasonOf = (
  { accountId, serverUrl }: Machine,
  refusal: RestorationRefusal,
): string => {
  switch (refusal) {
    case RestorationRefusal.AnotherAccount:
      return accountId
        ? 'the code was created by another account or on another server. Create it in the account this machine was paired with'
        : 'it was paired before Murr began to remember the account, so the chats here may belong to somebody else';
    case RestorationRefusal.NotRestorable:
      return 'it was unpaired on the Machines page, or its id belongs to another machine now';
    case RestorationRefusal.Unsupported:
      return `the server does not know how to do it. Check the address, this machine was paired with ${serverUrl}, and update the server`;
  }
};
