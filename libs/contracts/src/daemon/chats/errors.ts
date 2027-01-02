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
  McpServerNotFound: 'MCP_SERVER_NOT_FOUND',
  /** Another server has this name. */
  McpNameTaken: 'MCP_NAME_TAKEN',
  /** There are already `serversMaxCount` servers. */
  McpServersFull: 'MCP_SERVERS_FULL',
  /** `null` stands for a value the machine does not have, or had for another address. */
  McpSecretNeeded: 'MCP_SECRET_NEEDED',
  /** The file with the servers is damaged. Nothing is overwritten. */
  McpUnreadable: 'MCP_UNREADABLE',
  /** The server does not say how to sign in, or not in a safe way. */
  McpSignInUnsupported: 'MCP_SIGN_IN_UNSUPPORTED',
  /** The service does not register Murr by itself: the user needs an own app. */
  McpAppNeeded: 'MCP_APP_NEEDED',
  /** The service did not register this return address. Offer `loopback`. */
  McpReturnRefused: 'MCP_RETURN_REFUSED',
  /** The server or the service did not answer. Worth trying again. */
  McpSignInUnavailable: 'MCP_SIGN_IN_UNAVAILABLE',
  /** Nobody waits for this answer: it is late, was used, or is from elsewhere. */
  McpSignInUnknown: 'MCP_SIGN_IN_UNKNOWN',
  /** The user or the service said no. */
  McpSignInRefused: 'MCP_SIGN_IN_REFUSED',
  /** Not a link to a repository, folder or `SKILL.md` on github.com. */
  SkillLinkInvalid: 'SKILL_LINK_INVALID',
  /** No such repository, branch or tag, or the repository is private. */
  SkillSourceNotFound: 'SKILL_SOURCE_NOT_FOUND',
  /** GitHub did not answer as expected. Worth trying again. */
  SkillSourceUnavailable: 'SKILL_SOURCE_UNAVAILABLE',
  /** The repository is too large to download. */
  SkillSourceTooLarge: 'SKILL_SOURCE_TOO_LARGE',
  /** No usable `SKILL.md` there: it needs a name and a description. */
  SkillNotFound: 'SKILL_NOT_FOUND',
  /** See `SkillLimits`. */
  SkillTooLarge: 'SKILL_TOO_LARGE',
  /** It has links or names that could lead out of its folder or hide a file. */
  SkillUnsafe: 'SKILL_UNSAFE',
  /** The agent has another skill with this name, maybe its own. */
  SkillNameTaken: 'SKILL_NAME_TAKEN',
  /** The agent already has `skillsPerAgentMaxCount` skills. */
  SkillsFull: 'SKILLS_FULL',
  /** Something else is in place of the folder for skills, for example a link. */
  SkillsUnreadable: 'SKILLS_UNREADABLE',
} as const;
export type ChatsErrorCode =
  (typeof ChatsErrorCode)[keyof typeof ChatsErrorCode];
