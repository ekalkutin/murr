import {
  ChatCommand,
  RunStatus,
  type ChatDto,
} from '@murr/contracts/daemon/chats';

import {
  archivedChatsOfAgent,
  isActive,
  isUnread,
  sideChatsOfAgent,
} from './chat-status';
import type { ChatAgent } from './chats-source';
import type { MachineChats } from './machine-chats';

export const ChatSection = {
  NeedsYou: 'needs-you',
  Working: 'working',
  Waiting: 'waiting',
  Rest: 'rest',
  Archived: 'archived',
} as const;
export type ChatSection = (typeof ChatSection)[keyof typeof ChatSection];

export const ListedStatus = {
  NeedsAnswer: 'needs-answer',
  NotSent: 'not-sent',
  Failed: 'failed',
  Interrupted: 'interrupted',
  Answered: 'answered',
  Working: 'working',
  NotStarted: 'not-started',
  Stopped: 'stopped',
  Done: 'done',
} as const;
export type ListedStatus = (typeof ListedStatus)[keyof typeof ListedStatus];

export type ListedChat = {
  id: string;
  agent: ChatAgent;
  title: string;
  /** For an archived chat, when it was archived. */
  updatedAt: string;
  status: ListedStatus;
  isArchived: boolean;
};

const SECTION_OF: Record<ListedStatus, ChatSection> = {
  [ListedStatus.NeedsAnswer]: ChatSection.NeedsYou,
  [ListedStatus.NotSent]: ChatSection.NeedsYou,
  [ListedStatus.Failed]: ChatSection.NeedsYou,
  [ListedStatus.Interrupted]: ChatSection.NeedsYou,
  [ListedStatus.Answered]: ChatSection.NeedsYou,
  [ListedStatus.Working]: ChatSection.Working,
  [ListedStatus.NotStarted]: ChatSection.Waiting,
  [ListedStatus.Stopped]: ChatSection.Rest,
  [ListedStatus.Done]: ChatSection.Rest,
};

const statusOf = (chat: ChatDto): ListedStatus => {
  const { latestRun, needsAnswer } = chat;
  if (needsAnswer) return ListedStatus.NeedsAnswer;
  if (latestRun.status === RunStatus.Failed) return ListedStatus.Failed;
  if (latestRun.status === RunStatus.Interrupted)
    return ListedStatus.Interrupted;
  if (isActive(latestRun)) return ListedStatus.Working;
  if (isUnread(chat)) return ListedStatus.Answered;
  return latestRun.status === RunStatus.Cancelled
    ? ListedStatus.Stopped
    : ListedStatus.Done;
};

/** Chats that the machine has not created yet, or refused to. */
const requestedChats = (
  { requests, chats }: MachineChats,
  agent: ChatAgent,
): ListedChat[] =>
  Object.values(requests).flatMap(({ command, sentAt, rejection, isHeld }) => {
    if (command.command !== ChatCommand.CreateChat) return [];
    const { chatId, agentId, message } = command.data;
    if (agentId !== agent.id || chatId === agent.mainChatId || chats[chatId])
      return [];
    return {
      id: chatId,
      agent,
      title: message.text.trim(),
      updatedAt: sentAt,
      status:
        rejection || isHeld ? ListedStatus.NotSent : ListedStatus.NotStarted,
      isArchived: false,
    };
  });

const listed = (chat: ChatDto, agent: ChatAgent) => ({
  id: chat.id,
  agent,
  title: chat.title,
  status: statusOf(chat),
});

/** Without main chats: the list of agents already shows them. Newest first. */
export const allChats = (
  agents: ChatAgent[],
  machines: Record<string, MachineChats>,
): ListedChat[] =>
  agents
    .flatMap((agent) => {
      const state = agent.machine && machines[agent.machine.id];
      if (!state) return [];
      return [
        ...requestedChats(state, agent),
        ...sideChatsOfAgent(state, agent).map((chat) => ({
          ...listed(chat, agent),
          updatedAt: chat.updatedAt,
          isArchived: false,
        })),
        ...archivedChatsOfAgent(state, agent).map((chat) => ({
          ...listed(chat, agent),
          updatedAt: chat.archivedAt!,
          isArchived: true,
        })),
      ];
    })
    .toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt));

const sectionOf = ({ status, isArchived }: ListedChat): ChatSection =>
  isArchived ? ChatSection.Archived : SECTION_OF[status];

export const chatSections = (
  chats: ListedChat[],
): { section: ChatSection; chats: ListedChat[] }[] =>
  Object.values(ChatSection)
    .map((section) => ({
      section,
      chats: chats.filter((chat) => sectionOf(chat) === section),
    }))
    .filter((section) => section.chats.length > 0);
