import { describe, expect, it } from 'vitest';

import {
  ChatCommand,
  ChatsErrorCode,
  RunStatus,
  type ChatDto,
} from '@murr/contracts/daemon/chats';
import { AvatarKind } from '@murr/contracts/server/agents';

import { AgentSection } from './agent-section';
import { allChats, ChatSection, chatSections } from './all-chats';
import { chatsOfAgent, isArchivable } from './chat-status';
import type { ChatAgent } from './chats-source';
import {
  initialMachineChats,
  type MachineChats,
  type Request,
} from './machine-chats';
import {
  chatToOpen,
  closeChat,
  noOpenChats,
  showSelection,
  withoutMissing,
  withTabsOf,
  type OpenChats,
} from './open-chats';

const MACHINE = { id: 'machine', name: 'Laptop', publicKey: 'key' };
const agent: ChatAgent = {
  id: 'agent',
  mainChatId: 'main',
  name: 'Agent',
  description: '',
  avatar: {
    kind: AvatarKind.Generated,
    shape: 'squircle',
    expression: 'curieux',
    color: 'bleu',
  },
  machine: MACHINE,
};

const chat = (
  id: string,
  rest: Partial<ChatDto> = {},
  status:
    typeof RunStatus.Completed | typeof RunStatus.Running = RunStatus.Completed,
): ChatDto => ({
  id,
  agentId: agent.id,
  title: id,
  latestRun: {
    id: `run-${id}`,
    chatId: id,
    position: 0,
    status,
    startedAt: '2026-01-01T00:00:00.000Z',
    endedAt: null,
  },
  unknownMessageId: null,
  readPosition: 0,
  latestAgentMessagePosition: 0,
  needsAnswer: false,
  needsAnswerPosition: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...rest,
});
const unread = { latestAgentMessagePosition: 2 };
const archived = { archivedAt: '2026-01-03T00:00:00.000Z' };
const waiting = { needsAnswer: true, needsAnswerPosition: 1 };

const show = (...chatIds: (string | null)[]): OpenChats =>
  chatIds.reduce(
    (openChats, chatId) =>
      showSelection(
        openChats,
        { agentId: agent.id, chatId, section: null },
        agent,
      ),
    noOpenChats,
  );

describe('tabs', () => {
  it('opens one for every chat but the main one', () => {
    expect(show('a', 'main', 'b', 'a').byAgent[agent.id]).toEqual({
      chatIds: ['a', 'b'],
      shownId: 'a',
    });
  });

  it('remembers the last chat while a new one is written', () => {
    expect(show('a', null).byAgent[agent.id]?.shownId).toBe('a');
  });

  it('shows the previous tab after a closed one, then the main chat', () => {
    const openChats = closeChat(show('a', 'b'), agent, 'b');
    expect(openChats.byAgent[agent.id]).toEqual({
      chatIds: ['a'],
      shownId: 'a',
    });
    expect(closeChat(openChats, agent, 'a').byAgent[agent.id]?.shownId).toBe(
      'main',
    );
  });
});

it('skips tabs of chats that the machine no longer has', () => {
  const openChats = show('kept', 'deleted');
  const state = {
    ...initialMachineChats,
    chats: { kept: chat('kept') },
  };
  const restore = (isLoaded: boolean) =>
    withoutMissing(openChats, [agent], {
      [MACHINE.id]: { ...state, isLoaded },
    }).byAgent[agent.id];

  expect(restore(false)).toEqual(openChats.byAgent[agent.id]);
  expect(restore(true)).toEqual({ chatIds: ['kept'], shownId: 'kept' });
});

it('hides the tab of an archived chat until it is restored', () => {
  const openChats = show('a', 'archived', 'b', 'archived');
  const tabs = (rest: Partial<ChatDto>) =>
    withoutMissing(openChats, [agent], {
      [MACHINE.id]: {
        ...initialMachineChats,
        isLoaded: true,
        chats: {
          a: chat('a'),
          b: chat('b'),
          archived: chat('archived', rest),
        },
      },
    }).byAgent[agent.id];

  expect(tabs(archived)).toEqual({ chatIds: ['a', 'b'], shownId: 'a' });
  expect(tabs({})).toEqual(openChats.byAgent[agent.id]);
});

it('stays at the memory while the thread before it is archived', () => {
  const memory = {
    agentId: agent.id,
    chatId: null,
    section: AgentSection.Memory,
  };
  const openChats = showSelection(show('a', 'archived'), memory, agent);
  const shown = withoutMissing(openChats, [agent], {
    [MACHINE.id]: {
      ...initialMachineChats,
      isLoaded: true,
      chats: { a: chat('a'), archived: chat('archived', archived) },
    },
  });

  expect(shown.selection).toEqual(memory);
  // Where the closed tab of the memory leads.
  expect(shown.byAgent[agent.id]).toEqual({ chatIds: ['a'], shownId: 'a' });
});

it('skips tabs with chats of another agent', () => {
  const stranger = chat('stranger', { agentId: 'other' });
  const openChats: OpenChats = {
    ...noOpenChats,
    byAgent: { [agent.id]: { chatIds: ['stranger'], shownId: 'stranger' } },
  };
  const state = {
    ...initialMachineChats,
    isLoaded: true,
    chats: { stranger },
  };
  expect(
    withoutMissing(openChats, [agent], { [MACHINE.id]: state }).byAgent,
  ).toEqual({ [agent.id]: { chatIds: [], shownId: 'main' } });
});

it('takes the tabs of another window and keeps showing its own chat', () => {
  const own = show('a', 'b');
  const other = closeChat(show('b', 'a', 'c'), agent, 'b');
  const merged = withTabsOf(own, other);
  expect(merged.byAgent[agent.id]).toEqual({
    chatIds: ['a', 'c'],
    shownId: 'b',
  });
  expect(withTabsOf(merged, other)).toBe(merged);
});

describe('chatToOpen', () => {
  it('opens the main chat at first and the last open one later', () => {
    const chats = [chat('a'), chat('main')];
    expect(chatToOpen(agent, chats, undefined, false)).toBe('main');
    expect(chatToOpen(agent, chats, 'a', false)).toBe('a');
  });

  it('returns to the main chat when the agent is on screen', () => {
    expect(chatToOpen(agent, [chat('a'), chat('main')], 'a', true)).toBe(
      'main',
    );
  });

  it('prefers a chat that waits for an answer, unless the main one does', () => {
    const side = [chat('a'), chat('b', waiting)];
    expect(chatToOpen(agent, [...side, chat('main')], 'a', false)).toBe('b');
    expect(chatToOpen(agent, [...side, chat('main')], 'b', true)).toBe('main');
    expect(
      chatToOpen(agent, [...side, chat('main', waiting)], undefined, false),
    ).toBe('main');
  });

  it('opens an unread chat when nothing in the main one is new', () => {
    const side = [chat('a'), chat('b', unread)];
    expect(chatToOpen(agent, [...side, chat('main')], 'main', true)).toBe('b');
    expect(
      chatToOpen(agent, [...side, chat('main', unread)], undefined, false),
    ).toBe('main');
  });
});

const listedIds = (rest: Partial<MachineChats>) =>
  chatSections(
    allChats([agent], { [MACHINE.id]: { ...initialMachineChats, ...rest } }),
  ).map(({ section, chats }) => [section, chats.map(({ id }) => id)]);

it('lists side chats by what they want from the user, the latest first', () => {
  const chats = [
    chat('main', unread),
    chat('old', { updatedAt: '2026-01-01T00:00:00.000Z' }),
    chat('new', { updatedAt: '2026-01-02T00:00:00.000Z' }),
    chat('works', unread, RunStatus.Running),
    chat('unread', unread),
  ];
  expect(
    listedIds({
      chats: Object.fromEntries(chats.map((each) => [each.id, each])),
    }),
  ).toEqual([
    [ChatSection.NeedsYou, ['unread']],
    [ChatSection.Working, ['works']],
    [ChatSection.Rest, ['new', 'old']],
  ]);
});

it('lists archived chats apart, whatever they were, the last archived first', () => {
  const chats = [
    chat('done', { archivedAt: '2026-01-02T00:00:00.000Z' }),
    chat('unread', { ...unread, ...archived }),
    chat('kept'),
  ];
  const byId = Object.fromEntries(chats.map((each) => [each.id, each]));

  expect(listedIds({ chats: byId })).toEqual([
    [ChatSection.Rest, ['kept']],
    [ChatSection.Archived, ['unread', 'done']],
  ]);
  expect(
    chatsOfAgent({ ...initialMachineChats, chats: byId }, agent.id),
  ).toEqual([chats[2]]);
});

it('lets only a chat without work or questions be archived', () => {
  const side = (...args: Parameters<typeof chat>) =>
    isArchivable(chat(...args), agent);
  expect(side('done')).toBe(true);
  expect(side('works', {}, RunStatus.Running)).toBe(false);
  expect(side('asks', waiting)).toBe(false);
  expect(side('main')).toBe(false);
});

it('lists a chat before its machine creates it', () => {
  const request = (
    chatId: string,
    rejection: Request['rejection'] = null,
  ): Request => ({
    command: {
      id: `create-${chatId}`,
      command: ChatCommand.CreateChat,
      data: {
        chatId,
        agentId: agent.id,
        message: { id: `message-${chatId}`, text: 'Do it' },
      },
    },
    sentAt: '2026-01-01T00:00:00.000Z',
    isAccepted: false,
    rejection,
    isLeftover: false,
    isHeld: false,
  });
  expect(
    listedIds({
      chats: { created: chat('created') },
      requests: {
        main: request('main'),
        created: request('created'),
        sent: request('sent'),
        refused: request('refused', ChatsErrorCode.StorageFailed),
      },
    }),
  ).toEqual([
    [ChatSection.NeedsYou, ['refused']],
    [ChatSection.Waiting, ['sent']],
    [ChatSection.Rest, ['created']],
  ]);
});
