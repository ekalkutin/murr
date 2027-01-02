export const AgentsErrorCode = {
  AgentNotFound: 'AGENT_NOT_FOUND',
  AgentNameTaken: 'AGENT_NAME_TAKEN',
  /** The machine of the runtime may have been unpaired. */
  RuntimeNotFound: 'RUNTIME_NOT_FOUND',
  AvatarImageInvalid: 'AVATAR_IMAGE_INVALID',
  AvatarImageNotFound: 'AVATAR_IMAGE_NOT_FOUND',
} as const;
export type AgentsErrorCode =
  (typeof AgentsErrorCode)[keyof typeof AgentsErrorCode];
