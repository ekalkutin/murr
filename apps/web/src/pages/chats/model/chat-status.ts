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
  { isConnectionLost }: MachineChats,
  chats: ChatDto[],
): ChatMark | null =>
  mostUrgent(
    chats
      .map(chatMark)
      .filter((mark) => !isConnectionLost || mark !== ChatMark.Working),
  );

export const chatsOfAgent = (
  { chats }: MachineChats,
  agentId: string,
): ChatDto[] =>
  Object.values(chats)
    .filter((chat) => chat.agentId === agentId)
    .toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt));

/** `undefined` also for a chat of another agent. */
export const chatOfAgent = (
  { chats }: MachineChats,
  { id }: ChatAgent,
  chatId: string,
): ChatDto | undefined =>
  chats[chatId]?.agentId === id ? chats[chatId] : undefined;

/** All chats of the agent but the main one, the latest first. */
export const sideChatsOfAgent = (
  state: MachineChats,
  { id, mainChatId }: ChatAgent,
): ChatDto[] =>
  chatsOfAgent(state, id).filter((chat) => chat.id !== mainChatId);

/** Other chats where the agent changes the same folder right now. */
export const parallelChats = (state: MachineChats, chat: ChatDto): ChatDto[] =>
  isActive(chat.latestRun)
    ? chatsOfAgent(state, chat.agentId).filter(
        ({ id, latestRun }) => id !== chat.id && isActive(latestRun),
      )
    : [];
