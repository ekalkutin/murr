export const ChatsErrorCode = {
  /** One side has to be updated first. */
  UnsupportedProtocol: 'UNSUPPORTED_PROTOCOL',
  /** Nothing was saved, the disk may be full. The same command can be sent again. */
  StorageFailed: 'STORAGE_FAILED',
  /** A new chat or message needs an id that has never been used. */
  IdTaken: 'ID_TAKEN',
  AgentNotFound: 'AGENT_NOT_FOUND',
  ChatNotFound: 'CHAT_NOT_FOUND',
  RunNotFound: 'RUN_NOT_FOUND',
  /** Only the latest run of a chat can be continued, and only once. */
  RunNotInterrupted: 'RUN_NOT_INTERRUPTED',
  /** Also for an option the approval does not have. */
  ApprovalNotFound: 'APPROVAL_NOT_FOUND',
  /** Another client has answered it, or its run is over. */
  ApprovalClosed: 'APPROVAL_CLOSED',
} as const;
export type ChatsErrorCode =
  (typeof ChatsErrorCode)[keyof typeof ChatsErrorCode];
