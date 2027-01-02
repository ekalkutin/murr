import {
  RunStatus,
  type ChatDto,
  type RunDto,
} from '@murr/contracts/daemon/chats';

import type { ChatAgent } from './chats-source';
import type { MachineChats } from './machine-chats';

/**
 * What a list shows about a chat, the most urgent first. Work in one chat hides
 * an old failure in another until it is over.
 */
export const ChatMark = {
  NeedsAnswer: 'needs-answer',
  Working: 'working',
  Broken: 'broken',
  Unread: 'unread',
} as const;
export type ChatMark = (typeof ChatMark)[keyof typeof ChatMark];

const URGENCY = Object.values(ChatMark);

export const isActive = ({ status }: RunDto): boolean =>
  status === RunStatus.Running || status === RunStatus.Waiting;

/** Only the user decides whether such a run goes on. */
export const isBroken = ({ status }: RunDto): boolean =>
  status === RunStatus.Failed || status === RunStatus.Interrupted;

/** Lists and marks leave such a chat out, but it can still be opened. */
export const isArchived = (chat: ChatDto): boolean =>
  chat.archivedAt !== undefined;

/** The daemon refuses to archive others, so that no work goes out of sight. */
export const isArchivable = (
  chat: ChatDto,
  { mainChatId }: Pick<ChatAgent, 'mainChatId'>,
): boolean =>
  chat.id !== mainChatId && !isActive(chat.latestRun) && !chat.needsAnswer;

export const isUnread = (chat: ChatDto): boolean =>
  chat.latestAgentMessagePosition > chat.readPosition;

export const chatMark = (chat: ChatDto): ChatMark | null => {
  if (chat.needsAnswer) return ChatMark.NeedsAnswer;
  if (isBroken(chat.latestRun)) return ChatMark.Broken;
  if (isActive(chat.latestRun)) return ChatMark.Working;
  return isUnread(chat) ? ChatMark.Unread : null;
};

const mostUrgent = (marks: (ChatMark | null)[]): ChatMark | null =>
  URGENCY.find((mark) => marks.includes(mark)) ?? null;

export const chatsMark = (chats: ChatDto[]): ChatMark | null =>
  mostUrgent(chats.map(chatMark));

/** Nobody knows whether an agent works while its machine is out of reach. */
export const agentMark = (
  { isLinkLost }: MachineChats,
  chats: ChatDto[],
): ChatMark | null =>
  mostUrgent(
    chats
      .map(chatMark)
      .filter((mark) => !isLinkLost || mark !== ChatMark.Working),
  );

/** Without archived ones, the latest first. */
export const chatsOfAgent = (
  { chats }: MachineChats,
  agentId: string,
): ChatDto[] =>
  Object.values(chats)
    .filter((chat) => chat.agentId === agentId && !isArchived(chat))
    .toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt));

/** `undefined` also for a chat of another agent. */
export const chatOfAgent = (
  { chats }: MachineChats,
  { id }: ChatAgent,
  chatId: string,
): ChatDto | undefined =>
  chats[chatId]?.agentId === id ? chats[chatId] : undefined;

/** The one archived last comes first. */
export const archivedChatsOfAgent = (
  { chats }: MachineChats,
  { id }: ChatAgent,
): ChatDto[] =>
  Object.values(chats)
    .filter((chat) => chat.agentId === id && isArchived(chat))
    .toSorted((a, b) => b.archivedAt!.localeCompare(a.archivedAt!));

/** All chats of the agent but the main one and archived ones, the latest first. */
export const sideChatsOfAgent = (
  state: MachineChats,
  { id, mainChatId }: ChatAgent,
): ChatDto[] =>
  chatsOfAgent(state, id).filter((chat) => chat.id !== mainChatId);

/** Other chats where the agent changes the same folder right now. */
export const parallelChats = (
  state: MachineChats,
  agentId: string,
  chatId: string | null,
): ChatDto[] =>
  chatsOfAgent(state, agentId).filter(
    ({ id, latestRun }) =>
      id !== chatId && latestRun.status === RunStatus.Running,
  );
