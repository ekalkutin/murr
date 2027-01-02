import { z } from 'zod';

import {
  questionAnswersSchema,
  QuestionFormStatus,
  questionsSchema,
} from './question-form.dto.ts';

export const ChatItemKind = {
  Message: 'message',
  Action: 'action',
  Approval: 'approval',
  QuestionForm: 'question-form',
  /**
   * The runtime has lost its session, so the agent goes on in a new one. Of the
   * chat before this item it knows only a digest.
   */
  SessionLost: 'session-lost',
  /**
   * Work in the background was stopped after its run had ended, because of
   * `RunFailureCode.PermissionsTightened`.
   */
  WorkStopped: 'work-stopped',
  /** Never sent: an item of a newer daemon that this client cannot show. */
  Unknown: 'unknown',
} as const;
export type ChatItemKind = (typeof ChatItemKind)[keyof typeof ChatItemKind];

export const MessageAuthor = {
  Account: 'account',
  Agent: 'agent',
} as const;
export type MessageAuthor = (typeof MessageAuthor)[keyof typeof MessageAuthor];

/** Whether the agent has got a message of the account. */
export const MessageDelivery = {
  /** The daemon will pass it to the agent, after open approvals are closed. */
  Pending: 'pending',
  Delivered: 'delivered',
  /**
   * The agent has not got it. `continue-run` of its own run passes it again, and
   * `resend-message` does at any time.
   */
  Undelivered: 'undelivered',
  /**
   * The daemon or the runtime stopped while passing it. Only `resend-message`
   * passes it again.
   */
  Unknown: 'unknown',
} as const;
export type MessageDelivery =
  (typeof MessageDelivery)[keyof typeof MessageDelivery];

/** How far the agent has got with its message. */
export const MessageStatus = {
  Streaming: 'streaming',
  Completed: 'completed',
  /** The run ended first, the rest of the text will never come. */
  Unfinished: 'unfinished',
} as const;
export type MessageStatus = (typeof MessageStatus)[keyof typeof MessageStatus];

export const ActionStatus = {
  Pending: 'pending',
  Running: 'running',
  Completed: 'completed',
  Failed: 'failed',
  Cancelled: 'cancelled',
} as const;
export type ActionStatus = (typeof ActionStatus)[keyof typeof ActionStatus];

export const ApprovalStatus = {
  /** May outlive its run: a subagent can go on working after it. */
  Pending: 'pending',
  Approved: 'approved',
  Rejected: 'rejected',
  /** The session ended or the runtime withdrew it before anyone answered. */
  Expired: 'expired',
} as const;
export type ApprovalStatus =
  (typeof ApprovalStatus)[keyof typeof ApprovalStatus];

export const ApprovalOptionKind = {
  Approve: 'approve',
  Reject: 'reject',
} as const;
export type ApprovalOptionKind =
  (typeof ApprovalOptionKind)[keyof typeof ApprovalOptionKind];

const baseItemSchema = z.object({
  id: z.uuid(),
  chatId: z.uuid(),
  /** Changes when another run passes the message to the agent. */
  runId: z.uuid(),
  /** Orders the items and runs of a chat, because clocks of devices differ. */
  position: z.int().nonnegative(),
  createdAt: z.iso.datetime(),
});

const baseMessageSchema = baseItemSchema.extend({
  kind: z.literal(ChatItemKind.Message),
  text: z.string(),
});

export const accountMessageSchema = baseMessageSchema.extend({
  author: z.literal(MessageAuthor.Account),
  delivery: z.enum(MessageDelivery),
});
export type AccountMessageDto = z.infer<typeof accountMessageSchema>;

/** While it is streaming, `text` is what has arrived so far. */
export const agentMessageSchema = baseMessageSchema.extend({
  author: z.literal(MessageAuthor.Agent),
  status: z.enum(MessageStatus),
});
export type AgentMessageDto = z.infer<typeof agentMessageSchema>;

export const messageSchema = z.discriminatedUnion('author', [
  accountMessageSchema,
  agentMessageSchema,
]);
export type MessageDto = z.infer<typeof messageSchema>;

export const actionSchema = baseItemSchema.extend({
  kind: z.literal(ChatItemKind.Action),
  status: z.enum(ActionStatus),
  title: z.string(),
});
export type ActionDto = z.infer<typeof actionSchema>;

export const approvalOptionSchema = z.object({
  /** Given by the runtime. */
  id: z.string().min(1),
  kind: z.enum(ApprovalOptionKind),
  name: z.string(),
});
export type ApprovalOptionDto = z.infer<typeof approvalOptionSchema>;

const baseApprovalSchema = baseItemSchema.extend({
  kind: z.literal(ChatItemKind.Approval),
  title: z.string(),
  description: z.string().nullable(),
  options: z.array(approvalOptionSchema).min(1),
});

export const approvalSchema = z.discriminatedUnion('status', [
  baseApprovalSchema.extend({
    status: z.enum(ApprovalStatus).extract(['Pending', 'Expired']),
  }),
  baseApprovalSchema.extend({
    status: z.enum(ApprovalStatus).extract(['Approved', 'Rejected']),
    selectedOptionId: z.string().min(1),
  }),
]);
export type ApprovalDto = z.infer<typeof approvalSchema>;

const baseQuestionFormSchema = baseItemSchema.extend({
  kind: z.literal(ChatItemKind.QuestionForm),
  questions: questionsSchema,
});

export const questionFormSchema = z.discriminatedUnion('status', [
  baseQuestionFormSchema.extend({
    status: z.enum(QuestionFormStatus).exclude(['Answered']),
  }),
  baseQuestionFormSchema.extend({
    status: z.literal(QuestionFormStatus.Answered),
    answers: questionAnswersSchema,
  }),
]);
export type QuestionFormDto = z.infer<typeof questionFormSchema>;

export const sessionLostSchema = baseItemSchema.extend({
  kind: z.literal(ChatItemKind.SessionLost),
});
export type SessionLostDto = z.infer<typeof sessionLostSchema>;

export const workStoppedSchema = baseItemSchema.extend({
  kind: z.literal(ChatItemKind.WorkStopped),
});
export type WorkStoppedDto = z.infer<typeof workStoppedSchema>;

export const chatItemSchema = z.discriminatedUnion('kind', [
  messageSchema,
  actionSchema,
  approvalSchema,
  questionFormSchema,
  sessionLostSchema,
  workStoppedSchema,
]);
export type ChatItemDto = z.infer<typeof chatItemSchema>;

const KNOWN_KINDS: ReadonlySet<string> = new Set([
  ChatItemKind.Message,
  ChatItemKind.Action,
  ChatItemKind.Approval,
  ChatItemKind.QuestionForm,
  ChatItemKind.SessionLost,
  ChatItemKind.WorkStopped,
]);

const unknownItemSchema = baseItemSchema
  .extend({ kind: z.string().refine((kind) => !KNOWN_KINDS.has(kind)) })
  .transform((item) => ({ ...item, kind: ChatItemKind.Unknown }));

/** One item of a new kind must not cost the client the whole page. */
export const receivedChatItemSchema = z.union([
  chatItemSchema,
  unknownItemSchema,
]);
export type ReceivedChatItemDto = z.infer<typeof receivedChatItemSchema>;
