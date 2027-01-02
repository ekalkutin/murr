import type { ChatsErrorCode } from '@murr/contracts/daemon/chats';

export class McpException extends Error {
  constructor(
    public readonly code: ChatsErrorCode,
    options?: ErrorOptions,
  ) {
    super(`The MCP server cannot be used: ${code}`, options);
  }
}
