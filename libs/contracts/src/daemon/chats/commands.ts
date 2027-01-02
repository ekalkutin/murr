import { z } from 'zod';

import { ChatsLimits } from './validation.ts';

export const ChatCommand = {
  Subscribe: 'subscribe',
  LoadItems: 'load-items',
  CreateChat: 'create-chat',
  /** Joins the current run if there is one, otherwise starts a run. */
  SendMessage: 'send-message',
  /** Accepted for a finished run too: it may end while the command is on its way. */
  StopRun: 'stop-run',
  /** Starts a new run in place of an interrupted one. */
  ContinueRun: 'continue-run',
  AnswerApproval: 'answer-approval',
} as const;
export type ChatCommand = (typeof ChatCommand)[keyof typeof ChatCommand];

/** Everything up to `seq` is known. Another `storeId` means another database. */
export const chatsCursorSchema = z.object({
  storeId: z.uuid(),
  seq: z.int().nonnegative(),
});
export type ChatsCursorDto = z.infer<typeof chatsCursorSchema>;

/**
 * Comes first in every connection and stays the same in every protocol version.
 * The daemon accepts it after it has sent everything the client missed.
 */
export const subscribeSchema = z.object({
  protocolVersion: z.int(),
  /** `null` asks for a snapshot. */
  cursor: chatsCursorSchema.nullable(),
});
export type SubscribeDto = z.infer<typeof subscribeSchema>;

export const loadItemsSchema = z.object({
  chatId: z.uuid(),
  /** `null` loads the latest items. */
  beforePosition: z.int().nonnegative().nullable(),
});
export type LoadItemsDto = z.infer<typeof loadItemsSchema>;

/** The client chooses the id to show the message before the daemon has it. */
export const newMessageSchema = z.object({
  id: z.uuid(),
  text: z.string().trim().min(1).max(ChatsLimits.messageMaxLength),
});
export type NewMessageDto = z.infer<typeof newMessageSchema>;

export const createChatSchema = z.object({
  chatId: z.uuid(),
  agentId: z.uuid(),
  message: newMessageSchema,
});
export type CreateChatDto = z.infer<typeof createChatSchema>;

export const sendMessageSchema = z.object({
  chatId: z.uuid(),
  message: newMessageSchema,
});
export type SendMessageDto = z.infer<typeof sendMessageSchema>;

export const stopRunSchema = z.object({ runId: z.uuid() });
export type StopRunDto = z.infer<typeof stopRunSchema>;

export const continueRunSchema = z.object({ runId: z.uuid() });
export type ContinueRunDto = z.infer<typeof continueRunSchema>;

export const answerApprovalSchema = z.object({
  approvalId: z.uuid(),
  optionId: z.string().min(1),
});
export type AnswerApprovalDto = z.infer<typeof answerApprovalSchema>;

/** Commands that change something run once, even if sent again with the same `id`. */
const commandSchema = z.object({ id: z.uuid() });

export const chatCommandSchema = z.discriminatedUnion('command', [
  commandSchema.extend({
    command: z.literal(ChatCommand.Subscribe),
    data: subscribeSchema,
  }),
  commandSchema.extend({
    command: z.literal(ChatCommand.LoadItems),
    data: loadItemsSchema,
  }),
  commandSchema.extend({
    command: z.literal(ChatCommand.CreateChat),
    data: createChatSchema,
  }),
  commandSchema.extend({
    command: z.literal(ChatCommand.SendMessage),
    data: sendMessageSchema,
  }),
  commandSchema.extend({
    command: z.literal(ChatCommand.StopRun),
    data: stopRunSchema,
  }),
  commandSchema.extend({
    command: z.literal(ChatCommand.ContinueRun),
    data: continueRunSchema,
  }),
  commandSchema.extend({
    command: z.literal(ChatCommand.AnswerApproval),
    data: answerApprovalSchema,
  }),
]);
export type ChatCommandDto = z.infer<typeof chatCommandSchema>;
