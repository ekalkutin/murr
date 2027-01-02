import { DaemonException } from '../../../../shared/daemon.exception.js';

export class ChatsDatabaseTooNew extends DaemonException {
  constructor(path: string) {
    super(
      `The chats in ${path} were saved by a newer version of Murr. Run "murr update".`,
    );
  }
}
