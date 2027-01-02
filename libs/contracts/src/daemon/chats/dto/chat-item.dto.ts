import { z } from 'zod';

export const ChatItemKind = {
  Message: 'message',
  Action: 'action',
  Approval: 'approval',
} as const;
export type ChatItemKind = (typeof ChatItemKind)[keyof typeof ChatItemKind];

export const MessageAuthor = {
  Account: 'account',
  Agent: 'agent',
} as const;
export type MessageAuthor = (typeof MessageAuthor)[keyof typeof MessageAuthor];

export const MessageStatus = {
  Streaming: 'streaming',
  Completed: 'completed',
  /** The run ended before the agent finished the message. */
  Interrupted: 'interrupted',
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
  Pending: 'pending',
  Approved: 'approved',
  Rejected: 'rejected',
  /** The run ended before anyone answered. */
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

const itemSchema = z.object({
  id: z.uuid(),
  chatId: z.uuid(),
  /** Orders the items of a chat, because clocks of devices differ. */
  position: z.int().nonnegative(),
  createdAt: z.iso.datetime(),
});

export const messageSchema = itemSchema.extend({
  kind: z.literal(ChatItemKind.Message),
  author: z.enum(MessageAuthor),
  status: z.enum(MessageStatus),
  /** What has arrived so far while the message is streaming. */
  text: z.string(),
});
export type MessageDto = z.infer<typeof messageSchema>;

export const actionSchema = itemSchema.extend({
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

export const approvalSchema = itemSchema.extend({
  kind: z.literal(ChatItemKind.Approval),
  status: z.enum(ApprovalStatus),
  title: z.string(),
  description: z.string().nullable(),
  options: z.array(approvalOptionSchema).min(1),
});
export type ApprovalDto = z.infer<typeof approvalSchema>;

export const chatItemSchema = z.discriminatedUnion('kind', [
  messageSchema,
  actionSchema,
  approvalSchema,
]);
export type ChatItemDto = z.infer<typeof chatItemSchema>;
