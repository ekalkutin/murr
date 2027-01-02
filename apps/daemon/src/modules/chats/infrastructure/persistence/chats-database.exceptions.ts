import { DaemonException } from '../../../../shared/daemon.exception.js';

export class ChatsDatabaseTooNew extends DaemonException {
  constructor(path: string) {
    super(
      `The chats in ${path} were saved by a newer version of Murr. Run "murr update".`,
    );
  }
}

export class ChatsOfAnotherMachine extends DaemonException {
  constructor(path: string) {
    super(
      `The chats in ${path} belong to another machine or an earlier pairing. Murr neither shows nor deletes them. Move the file and ${path}-wal to another folder to start with no chats.`,
    );
  }
}

export class ChatsDatabaseMissing extends DaemonException {
  constructor(path: string) {
    super(
      `${path} is missing, but its latest changes are still in ${path}-wal. Put the file back, or move ${path}-wal to another folder to start with no chats.`,
    );
  }
}
