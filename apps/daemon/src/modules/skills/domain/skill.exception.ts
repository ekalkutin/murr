import type { ChatsErrorCode } from '@murr/contracts/daemon/chats';

export class SkillException extends Error {
  constructor(
    public readonly code: ChatsErrorCode,
    options?: ErrorOptions,
  ) {
    super(`The skill cannot be used: ${code}`, options);
  }
}
