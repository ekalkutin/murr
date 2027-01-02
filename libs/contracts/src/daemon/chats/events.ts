import { z } from 'zod';

import { chatsCursorSchema } from './commands.ts';
import { chatItemSchema } from './dto/chat-item.dto.ts';
import { chatSchema } from './dto/chat.dto.ts';
import { ChatsErrorCode } from './errors.ts';

export const ChatEvent = {
  CommandAccepted: 'command-accepted',
  CommandRejected: 'command-rejected',
  /** Replaces everything the client knows. */
  Snapshot: 'snapshot',
  /** Answers `load-items`. */
  ItemsLoaded: 'items-loaded',
  ChatChanged: 'chat-changed',
  ChatDeleted: 'chat-deleted',
  ItemChanged: 'item-changed',
  MessageChunk: 'message-chunk',
} as const;
export type ChatEvent = (typeof ChatEvent)[keyof typeof ChatEvent];

/** Changes arrive in the order of `seq`. Numbers may be skipped. */
const changeSchema = z.object({ seq: z.int().positive() });

/**
 * Has no `seq`: after a break the daemon sends a streaming message again as one
 * chunk with offset 0, and a finished one as `item-changed`.
 */
export const messageChunkSchema = z.object({
  chatId: z.uuid(),
  messageId: z.uuid(),
  /** Length of the text before this chunk, as in `String.length`. */
  offset: z.int().nonnegative(),
  text: z.string(),
});
export type MessageChunkDto = z.infer<typeof messageChunkSchema>;

export const chatEventSchema = z.discriminatedUnion('event', [
  z.object({
    event: z.literal(ChatEvent.CommandAccepted),
    data: z.object({ commandId: z.uuid() }),
  }),
  z.object({
    event: z.literal(ChatEvent.CommandRejected),
    data: z.object({ commandId: z.uuid(), code: z.enum(ChatsErrorCode) }),
  }),
  z.object({
    event: z.literal(ChatEvent.Snapshot),
    data: z.object({ cursor: chatsCursorSchema, chats: z.array(chatSchema) }),
  }),
  z.object({
    event: z.literal(ChatEvent.ItemsLoaded),
    data: z.object({
      commandId: z.uuid(),
      items: z.array(chatItemSchema),
      hasMore: z.boolean(),
    }),
  }),
  z.object({
    event: z.literal(ChatEvent.ChatChanged),
    data: changeSchema.extend({ chat: chatSchema }),
  }),
  z.object({
    event: z.literal(ChatEvent.ChatDeleted),
    data: changeSchema.extend({ chatId: z.uuid() }),
  }),
  z.object({
    event: z.literal(ChatEvent.ItemChanged),
    data: changeSchema.extend({ item: chatItemSchema }),
  }),
  z.object({
    event: z.literal(ChatEvent.MessageChunk),
    data: messageChunkSchema,
  }),
]);
export type ChatEventDto = z.infer<typeof chatEventSchema>;
