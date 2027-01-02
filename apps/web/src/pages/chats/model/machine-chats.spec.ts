import { describe, expect, it } from 'vitest';

import {
  ChatCommand,
  ChatEvent,
  ChatItemKind,
  ChatsErrorCode,
  MessageAuthor,
  MessageDelivery,
  MessageStatus,
  RunStatus,
  type ChatCommandDto,
  type ChatDto,
  type ChatEventDto,
  type ChatItemDto,
  type RunDto,
} from '@murr/contracts/daemon/chats';
import { LinkProblem, LinkStatus, type LinkState } from '@murr/link/client';

import { buildFeed } from './chat-feed';
import { isRequested, rejectedActions } from './chat-requests';
import { chatMark, ChatMark, chatsMark, parallelChats } from './chat-status';
import {
  initialMachineChats,
  machineChatsReducer,
  type MachineChats,
} from './machine-chats';

const CHAT_ID = 'chat';
const AGENT_ID = 'agent';
const START = Date.parse('2027-01-01T10:00:00.000Z');

const at = (minutes: number) =>
  new Date(START + minutes * 60_000).toISOString();

const run = (id: string, position: number, status: RunStatus): RunDto => {
  const base = {
    id,
    chatId: CHAT_ID,
    position,
    startedAt: at(0),
    endedAt: null,
  };
  return status === RunStatus.Failed
    ? { ...base, status, failureReason: null }
    : { ...base, status };
};

const chat = (latestRun: RunDto, changes: Partial<ChatDto> = {}): ChatDto => ({
  id: CHAT_ID,
  agentId: AGENT_ID,
  title: 'title',
  latestRun,
  unknownMessageId: null,
  readPosition: 0,
  latestAgentMessagePosition: 0,
  needsAnswer: false,
  needsAnswerPosition: null,
  createdAt: at(0),
  updatedAt: at(0),
  ...changes,
});

const item = (position: number, minutes = 0) => ({
  id: `item-${position}`,
  chatId: CHAT_ID,
  runId: 'run',
  position,
  createdAt: at(minutes),
});

const agentMessage = (position: number, minutes = 0): ChatItemDto => ({
  ...item(position, minutes),
  kind: ChatItemKind.Message,
  author: MessageAuthor.Agent,
  status: MessageStatus.Streaming,
  text: '',
});

const receive = (state: MachineChats, ...events: ChatEventDto[]) =>
  events.reduce(
    (current, event) =>
      machineChatsReducer(current, { type: 'event-received', event }),
    state,
  );

const sendCommand = (state: MachineChats, command: ChatCommandDto) =>
  machineChatsReducer(state, { type: 'command-sent', command, sentAt: at(1) });

const snapshot = (...chats: ChatDto[]): ChatEventDto => ({
  event: ChatEvent.Snapshot,
  data: { cursor: { storeId: 'store', seq: 1 }, chats },
});

const changed = (next: ChatItemDto): ChatEventDto => ({
  event: ChatEvent.ItemChanged,
  data: { seq: 2, item: next },
});

const sendMessage: ChatCommandDto = {
  id: 'command',
  command: ChatCommand.SendMessage,
  data: { chatId: CHAT_ID, message: { id: 'item-5', text: 'hi' } },
};

const loaded = receive(
  initialMachineChats,
  snapshot(chat(run('run', 0, RunStatus.Completed))),
);

describe('machineChatsReducer', () => {
  it('has lost the link until it is online again', () => {
    const offline: LinkState = {
      status: LinkStatus.Offline,
      failure: { problem: LinkProblem.MachineOffline },
    };
    const links: [LinkState, boolean][] = [
      [{ status: LinkStatus.Connecting }, false],
      [{ status: LinkStatus.Online }, false],
      [{ status: LinkStatus.Reconnecting }, true],
      [offline, true],
      [{ status: LinkStatus.Online }, false],
      // The browser has brought the page back.
      [{ status: LinkStatus.Connecting }, true],
    ];
    let state = initialMachineChats;
    for (const [link, isLost] of links) {
      state = machineChatsReducer(state, { type: 'link-changed', link });
      expect(state.isLinkLost).toBe(isLost);
    }
  });

  it('puts chunks where they belong even if one comes twice', () => {
    const chunk = (offset: number, text: string): ChatEventDto => ({
      event: ChatEvent.MessageChunk,
      data: { chatId: CHAT_ID, messageId: 'item-1', offset, text },
    });
    const state = receive(
      loaded,
      changed(agentMessage(1)),
      chunk(0, 'one '),
      chunk(4, 'two'),
      chunk(4, 'two'),
    );
    expect(state.items['item-1']).toMatchObject({ text: 'one two' });
  });

  it('shows a sent message until the daemon sends it back', () => {
    const sent = sendCommand(loaded, sendMessage);
    const accepted = receive(sent, {
      event: ChatEvent.CommandAccepted,
      data: { commandId: 'command' },
    });
    expect(buildFeed(accepted, AGENT_ID, CHAT_ID)).toMatchObject([
      { kind: 'outgoing', text: 'hi' },
    ]);

    const received = receive(
      accepted,
      changed({
        ...item(5),
        kind: ChatItemKind.Message,
        author: MessageAuthor.Account,
        delivery: MessageDelivery.Delivered,
        text: 'hi',
      }),
    );
    expect(
      buildFeed(received, AGENT_ID, CHAT_ID).map(({ kind }) => kind),
    ).toEqual(['time', 'item']);
    expect(received.requests).toEqual({});
  });

  it('keeps a rejected message in the feed and other commands apart', () => {
    const rejected = (commandId: string): ChatEventDto => ({
      event: ChatEvent.CommandRejected,
      data: { commandId, code: ChatsErrorCode.StorageFailed },
    });
    let state = sendCommand(loaded, sendMessage);
    state = sendCommand(state, {
      id: 'stop',
      command: ChatCommand.StopRun,
      data: { runId: 'run' },
    });
    expect(isRequested(state, CHAT_ID, ChatCommand.StopRun)).toBe(true);

    state = receive(state, rejected('command'), rejected('stop'));
    expect(buildFeed(state, AGENT_ID, CHAT_ID)).toMatchObject([
      { request: { rejection: ChatsErrorCode.StorageFailed } },
    ]);
    expect(rejectedActions(state, CHAT_ID)).toHaveLength(1);
    expect(rejectedActions(state, 'other')).toEqual([]);
    expect(isRequested(state, CHAT_ID, ChatCommand.StopRun)).toBe(false);
  });

  it('remembers where the next page starts', () => {
    const state = receive(
      sendCommand(loaded, {
        id: 'load',
        command: ChatCommand.LoadItems,
        data: { chatId: CHAT_ID, beforePosition: null },
      }),
      {
        event: ChatEvent.ItemsLoaded,
        data: {
          commandId: 'load',
          items: [agentMessage(7), agentMessage(8)],
          runs: [],
          hasMore: true,
        },
      },
    );
    expect(state.histories[CHAT_ID]).toEqual({
      hasMore: true,
      firstPosition: 7,
    });
  });
});

const loadItems = (
  id: string,
  beforePosition: number | null,
): ChatCommandDto => ({
  id,
  command: ChatCommand.LoadItems,
  data: { chatId: CHAT_ID, beforePosition },
});

const itemsLoaded = (
  commandId: string,
  items: ChatItemDto[],
): ChatEventDto => ({
  event: ChatEvent.ItemsLoaded,
  data: { commandId, items, runs: [], hasMore: false },
});

const completed = chat(run('run', 0, RunStatus.Completed));

describe('after a break', () => {
  const accepted: ChatEventDto = {
    event: ChatEvent.CommandAccepted,
    data: { commandId: 'command' },
  };

  it('asks for the last page again, but not for older ones', () => {
    const state = [loadItems('last', null), loadItems('older', 7)].reduce(
      sendCommand,
      loaded,
    );
    expect(Object.keys(receive(state, snapshot(completed)).requests)).toEqual([
      'last',
    ]);
  });

  it('shows a message once if it came back with a page', () => {
    const state = [sendMessage, loadItems('last', null)].reduce(
      sendCommand,
      loaded,
    );
    const message: ChatItemDto = {
      ...item(5),
      kind: ChatItemKind.Message,
      author: MessageAuthor.Account,
      delivery: MessageDelivery.Delivered,
      text: 'hi',
    };
    expect(receive(state, itemsLoaded('last', [message])).requests).toEqual({});
  });

  it('does not wait for an accepted message that is above the page', () => {
    const state = [sendMessage, loadItems('last', null)].reduce(
      sendCommand,
      loaded,
    );
    const page = itemsLoaded('last', [agentMessage(40)]);
    expect(Object.keys(receive(state, page).requests)).toEqual(['command']);
    expect(receive(state, accepted, page).requests).toEqual({});
  });
});

describe('an erased chat', () => {
  const deleted: ChatEventDto = {
    event: ChatEvent.ChatDeleted,
    data: { seq: 5, chatId: CHAT_ID },
  };
  const unsent = [
    sendMessage,
    {
      id: 'stop',
      command: ChatCommand.StopRun,
      data: { runId: 'run' },
    } satisfies ChatCommandDto,
  ].reduce(sendCommand, receive(loaded, changed(agentMessage(1))));

  it('leaves nothing, even if it is deleted twice', () => {
    const state = receive(unsent, deleted, deleted);
    expect(state).toMatchObject({ chats: {}, items: {}, requests: {} });
    expect(buildFeed(state, AGENT_ID, CHAT_ID)).toEqual([]);
  });

  it('comes back empty', () => {
    const state = receive(unsent, deleted, deleted, {
      event: ChatEvent.ChatChanged,
      data: { seq: 6, chat: completed },
    });
    expect(state.chats[CHAT_ID]).toBeDefined();
    expect(buildFeed(state, AGENT_ID, CHAT_ID)).toEqual([]);
  });

  it('takes its messages away when a snapshot lacks it', () => {
    expect(receive(unsent, snapshot()).requests).toEqual({});
    // The machine has not created this one yet.
    const created = sendCommand(loaded, {
      id: 'create',
      command: ChatCommand.CreateChat,
      data: {
        chatId: 'new',
        agentId: AGENT_ID,
        message: { id: 'message', text: 'hi' },
      },
    });
    expect(Object.keys(receive(created, snapshot()).requests)).toEqual([
      'create',
    ]);
  });
});

describe('buildFeed', () => {
  it('has nothing for another agent, whose chat this is not', () => {
    const state = receive(loaded, changed(agentMessage(1)));
    expect(buildFeed(state, AGENT_ID, CHAT_ID)).not.toEqual([]);
    expect(buildFeed(state, 'other', CHAT_ID)).toEqual([]);

    const requested = sendCommand(initialMachineChats, {
      id: 'create',
      command: ChatCommand.CreateChat,
      data: {
        chatId: CHAT_ID,
        agentId: AGENT_ID,
        message: { id: 'message', text: 'hi' },
      },
    });
    expect(buildFeed(requested, AGENT_ID, CHAT_ID)).toHaveLength(1);
    expect(buildFeed(requested, 'other', CHAT_ID)).toEqual([]);
  });

  it('ends every run where the next one starts', () => {
    const state = receive(
      initialMachineChats,
      snapshot(chat(run('second', 3, RunStatus.Interrupted))),
      changed(agentMessage(1)),
      changed(agentMessage(4, 20)),
      changed(agentMessage(5, 21)),
      {
        event: ChatEvent.RunChanged,
        data: { seq: 3, run: run('first', 0, RunStatus.Cancelled) },
      },
    );
    expect(buildFeed(state, AGENT_ID, CHAT_ID)).toMatchObject([
      { kind: 'time' },
      { kind: 'item', isGrouped: false },
      { kind: 'outcome', run: { id: 'first' }, isLatest: false },
      { kind: 'time' },
      { kind: 'item', isGrouped: false },
      { kind: 'item', isGrouped: true },
      { kind: 'outcome', run: { id: 'second' }, isLatest: true },
    ]);
  });
});

describe('chat marks', () => {
  const unread = { latestAgentMessagePosition: 4 };
  const completed = run('run', 0, RunStatus.Completed);

  it('shows the most urgent first', () => {
    const waiting = chat(run('run', 0, RunStatus.Waiting), {
      ...unread,
      needsAnswer: true,
    });
    expect(chatMark(waiting)).toBe(ChatMark.NeedsAnswer);
    expect(chatMark(chat(completed, unread))).toBe(ChatMark.Unread);
    expect(chatMark(chat(completed))).toBeNull();
    expect(chatsMark([chat(completed, unread), waiting])).toBe(
      ChatMark.NeedsAnswer,
    );
  });

  it('finds other working chats of the same agent only', () => {
    const working = run('run', 0, RunStatus.Running);
    const open = chat(working);
    const state = receive(
      initialMachineChats,
      snapshot(
        open,
        chat(working, { id: 'same' }),
        chat(working, { id: 'stranger', agentId: 'other' }),
        chat(completed, { id: 'done' }),
      ),
    );
    expect(parallelChats(state, AGENT_ID, CHAT_ID).map(({ id }) => id)).toEqual(
      ['same'],
    );
    // A chat that is only being written has no id.
    expect(parallelChats(state, AGENT_ID, null)).toHaveLength(2);
  });
});
