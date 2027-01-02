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
      `${path} is missing or empty, but other files of the chats are still next to it. Put it back, restore it from ${path}.backup, or move these files to another folder to start with no chats.`,
    );
  }
}

export class ChatsBackupFailed extends DaemonException {
  constructor(path: string, cause: unknown) {
    super(
      `Could not back up the chats in ${path} before updating them, so they were left as they are. Check the free disk space.`,
      { cause },
    );
  }
}
