export const ChatsErrorCode = {
  /** The daemon does not know this command, or its data is wrong. */
  InvalidCommand: 'INVALID_COMMAND',
  /** `subscribe` has to come first. */
  NotSubscribed: 'NOT_SUBSCRIBED',
  /** Nothing was saved, the disk may be full. The same command can be sent again. */
  StorageFailed: 'STORAGE_FAILED',
  /** A new chat, message or command needs an id that has never been used. */
  IdTaken: 'ID_TAKEN',
  AgentNotFound: 'AGENT_NOT_FOUND',
  ChatNotFound: 'CHAT_NOT_FOUND',
  /** It is the main chat, or the agent works in it or waits for an answer. */
  ChatNotArchivable: 'CHAT_NOT_ARCHIVABLE',
  MessageNotFound: 'MESSAGE_NOT_FOUND',
  /** Its run or delivery is not what the user saw: another client may have sent it again. */
  MessageDeliveryChanged: 'MESSAGE_DELIVERY_CHANGED',
  RunNotFound: 'RUN_NOT_FOUND',
  /** Only the latest run of a chat can be continued, if it failed or was interrupted. */
  RunNotContinuable: 'RUN_NOT_CONTINUABLE',
  /** The agent may not know the task: `unknownMessageId` has to be sent again. */
  RunNeedsResend: 'RUN_NEEDS_RESEND',
  /** Also for an option the approval does not have. */
  ApprovalNotFound: 'APPROVAL_NOT_FOUND',
  /** Another client has answered it, or its run is over. */
  ApprovalClosed: 'APPROVAL_CLOSED',
  QuestionFormNotFound: 'QUESTION_FORM_NOT_FOUND',
  /** It has been answered or skipped, or the agent does not wait for it anymore. */
  QuestionFormClosed: 'QUESTION_FORM_CLOSED',
  /** A question or an option is not in the form, or it does not allow this answer. */
  AnswerInvalid: 'ANSWER_INVALID',
  /** The agent or another client has changed the file. Load it again. */
  MemoryChanged: 'MEMORY_CHANGED',
  /** See `maxMemorySizeOf()`. */
  MemoryTooLarge: 'MEMORY_TOO_LARGE',
  /** The agent already has `topicsMaxCount` topics. */
  MemoryFull: 'MEMORY_FULL',
  /** Something else is in place of the file or folder, for example a link. */
  MemoryUnreadable: 'MEMORY_UNREADABLE',
} as const;
export type ChatsErrorCode =
  (typeof ChatsErrorCode)[keyof typeof ChatsErrorCode];
