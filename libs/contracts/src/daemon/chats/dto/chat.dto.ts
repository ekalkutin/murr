import { z } from 'zod';

import { MessageAuthor } from './chat-item.dto.ts';
import { runSchema } from './run.dto.ts';

/**
 * Every agent has a main chat for as long as it exists. It starts with the first
 * message, as any other chat, and is deleted only together with the agent.
 */
export const mainChatIdOf = (agentId: string): string => agentId;

export const latestMessageSchema = z.object({
  author: z.enum(MessageAuthor),
  /** Only the beginning, enough for a list. */
  text: z.string(),
  createdAt: z.iso.datetime(),
});
export type LatestMessageDto = z.infer<typeof latestMessageSchema>;

export const chatSchema = z.object({
  id: z.uuid(),
  agentId: z.uuid(),
  title: z.string(),
  latestRun: runSchema,
  /** Without the one the agent is still writing. */
  latestMessage: latestMessageSchema.optional(),
  /**
   * The message of `latestRun` with `MessageDelivery.Unknown`, otherwise `null`.
   * While there is one, offer `resend-message` instead of `continue-run` and warn
   * that the agent may already have the message.
   */
  unknownMessageId: z.uuid().nullable(),
  /**
   * The chat is unread while `latestAgentMessagePosition` is greater than
   * `readPosition`. All devices share the mark. Both are 0 until there is
   * something to read: position 0 always belongs to the first run.
   */
  readPosition: z.int().nonnegative(),
  /**
   * The latest message of the agent that has no streaming ones up to it. So a
   * message becomes unread when it ends, not while it is being written.
   */
  latestAgentMessagePosition: z.int().nonnegative(),
  /** An approval or questions are pending. Reading the chat does not change it. */
  needsAnswer: z.boolean(),
  /** Of the earliest pending approval or questions, `null` if there are none. */
  needsAnswerPosition: z.int().nonnegative().nullable(),
  createdAt: z.iso.datetime(),
  /**
   * Changes when a run starts or changes its status. Messages sent during a run,
   * items and reading do not change it.
   */
  updatedAt: z.iso.datetime(),
  /** Missing while the chat is not in the archive. */
  archivedAt: z.iso.datetime().optional(),
});
export type ChatDto = z.infer<typeof chatSchema>;
