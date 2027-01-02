import type { ChatsErrorCode } from '@murr/contracts/daemon/chats';

export class MemoryRejected extends Error {
  constructor(public readonly code: ChatsErrorCode) {
    super(code);
  }
}
