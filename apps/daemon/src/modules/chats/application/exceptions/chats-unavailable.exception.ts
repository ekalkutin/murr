import { DaemonException } from '../../../../shared/daemon.exception.js';

export class ChatsUnavailable extends DaemonException {
  /** `cause` — `null`, пока чаты ещё открываются. */
  constructor(cause: unknown) {
    super(
      cause instanceof Error
        ? `Chats are not available: ${cause.message}`
        : 'Chats are not ready yet',
      { cause },
    );
  }
}
