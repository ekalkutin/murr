export const ChatsLimits = {
  messageMaxLength: 100_000,
  answerMaxLength: 10_000,
  /** The daemon rejects a shorter text too, see `MemoryLimits`. */
  memoryMaxLength: 100_000,
} as const;
