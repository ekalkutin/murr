// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import {
  ChatCommand,
  ChatEvent,
  ChatsErrorCode,
  type ChatCommandDto,
  type ChatDto,
  type ChatEventDto,
  type ReceivedChatItemDto,
} from '@murr/contracts/daemon/chats';

import { AccountStorage } from '../../../shared/session';

import { buildFeed } from './chat-feed';
import type { ChatAgent, MachineListener } from './chats-source';
import { ConnectedMachines } from './connected-machines';
import { dropUnsentOfLostAgents } from './unsent-messages';

const MACHINE = { id: 'machine', publicKey: 'key' };
const AGENT_ID = crypto.randomUUID();
const CHAT_ID = crypto.randomUUID();
const CHAT = { id: CHAT_ID, agentId: AGENT_ID } as ChatDto;
const MESSAGE = { id: crypto.randomUUID(), text: 'hi' };
const ITEM = {
  id: MESSAGE.id,
  chatId: CHAT_ID,
  kind: 'message',
  position: 1,
  createdAt: new Date().toISOString(),
} as ReceivedChatItemDto;

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

const openPage = (...chats: ChatDto[]) => {
  const machines = new ConnectedMachines(new AccountStorage('ann'));
  const send = vi.fn<(command: ChatCommandDto) => void>();
  let listener!: MachineListener;
  machines.connect(MACHINE, (_machine, given) => {
    listener = given;
    return { send, forget: () => {}, reconnect: () => {}, close: () => {} };
  });
  const receive = (event: ChatEventDto) => {
    listener.onEvent(event);
    vi.runAllTimers();
  };
  receive({
    event: ChatEvent.Snapshot,
    data: { cursor: { storeId: crypto.randomUUID(), seq: 1 }, chats },
  });
  return {
    machines,
    send,
    receive,
    onEvent: listener.onEvent,
    sendMessage: () =>
      machines.send(MACHINE.id, {
        command: ChatCommand.SendMessage,
        data: { chatId: CHAT_ID, message: MESSAGE },
      }),
    accept: (commandId: string) =>
      receive({ event: ChatEvent.CommandAccepted, data: { commandId } }),
    loadHistory: (items: ReceivedChatItemDto[]) => {
      machines.send(MACHINE.id, {
        command: ChatCommand.LoadItems,
        data: { chatId: CHAT_ID, beforePosition: null },
      });
      const commandId = send.mock.calls.at(-1)![0].id;
      receive({
        event: ChatEvent.ItemsLoaded,
        data: { commandId, items, runs: [], hasMore: true },
      });
    },
    outgoing: () =>
      buildFeed(machines.get()[MACHINE.id]!, AGENT_ID, CHAT_ID).flatMap(
        (entry) => (entry.kind === 'outgoing' ? [entry.request] : []),
      ),
  };
};

it('keeps an unconfirmed message and sends it only when asked', () => {
  const closed = openPage(CHAT);
  closed.sendMessage();
  const { id } = closed.send.mock.calls[0]![0];

  const page = openPage(CHAT);
  expect(page.outgoing()).toMatchObject([{ command: { id }, isHeld: true }]);
  expect(page.send).not.toHaveBeenCalled();

  page.machines.sendHeld(MACHINE.id, id);
  expect(page.send.mock.calls[0]![0]).toEqual(closed.send.mock.calls[0]![0]);
  expect(page.outgoing()).toMatchObject([{ isHeld: false }]);

  page.accept(id);
  expect(localStorage).toHaveLength(0);
});

it('keeps the first message of a chat that the machine does not have', () => {
  openPage().machines.send(MACHINE.id, {
    command: ChatCommand.CreateChat,
    data: { chatId: CHAT_ID, agentId: AGENT_ID, message: MESSAGE },
  });

  expect(openPage().outgoing()).toMatchObject([{ isHeld: true }]);
});

it('forgets a message that arrived although nobody confirmed it', () => {
  openPage(CHAT).sendMessage();

  const page = openPage(CHAT);
  page.loadHistory([ITEM]);
  expect(page.outgoing()).toEqual([]);
  expect(localStorage).toHaveLength(0);
});

it('does not wait for an old message that the machine has confirmed again', () => {
  openPage(CHAT).sendMessage();

  const page = openPage(CHAT);
  page.loadHistory([]);
  const { id } = page.outgoing()[0]!.command;
  page.machines.sendHeld(MACHINE.id, id);
  page.accept(id);
  expect(page.outgoing()).toEqual([]);
});

it('keeps a message that the machine has refused', () => {
  const page = openPage(CHAT);
  page.sendMessage();
  page.receive({
    event: ChatEvent.CommandRejected,
    data: {
      commandId: page.send.mock.calls[0]![0].id,
      code: ChatsErrorCode.StorageFailed,
    },
  });

  expect(openPage(CHAT).outgoing()).toMatchObject([{ isHeld: true }]);
});

it('erases a message together with its chat or agent', () => {
  openPage(CHAT).sendMessage();
  expect(openPage().outgoing()).toEqual([]);
  expect(localStorage).toHaveLength(0);

  openPage(CHAT).sendMessage();
  const storage = new AccountStorage('ann');
  dropUnsentOfLostAgents(storage, [{ id: AGENT_ID } as ChatAgent]);
  expect(localStorage).toHaveLength(1);
  dropUnsentOfLostAgents(storage, []);
  expect(localStorage).toHaveLength(0);
});

it('shows many changes of the machine at once', () => {
  const { machines, onEvent } = openPage(CHAT);
  const listener = vi.fn();
  machines.subscribe(listener);
  for (const seq of [2, 3, 4])
    onEvent({ event: ChatEvent.ItemChanged, data: { seq, item: ITEM } });
  vi.runAllTimers();
  expect(listener).toHaveBeenCalledOnce();
});
