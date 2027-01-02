import { DaemonException } from '../../../../shared/daemon.exception.js';

export class MachineAlreadyPaired extends DaemonException {
  constructor(name: string) {
    super(
      `This machine is already paired as "${name}". Add --replace to pair it again, its chats on this machine will be deleted.`,
    );
  }
}
