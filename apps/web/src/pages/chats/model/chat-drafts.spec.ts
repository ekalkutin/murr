// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest';

import {
  ChatEvent,
  RunStatus,
  type ChatDto,
} from '@murr/contracts/daemon/chats';

import { AccountStorage } from '../../../shared/session';

import {
  DraftKind,
  draftName,
  dropDraftsOfChat,
  dropLostDrafts,
} from './chat-drafts';
import type { ChatAgent, MachineListener } from './chats-source';
import { ConnectedMachines } from './connected-machines';
import { initialMachineChats } from './machine-chats';

const MACHINE = { id: 'machine', name: 'Laptop', publicKey: 'key' };
const agent = {
  id: 'agent',
  mainChatId: 'agent',
  machine: MACHINE,
} as ChatAgent;

const message = (agentId: string | null, chatId: string | null) =>
  draftName(DraftKind.Message, agentId, chatId);

beforeEach(() => localStorage.clear());

it('keeps drafts of one account apart from another', () => {
  const ann = new AccountStorage('ann');
  ann.set(message('agent', 'chat'), 'secret');
  expect(new AccountStorage('bob').names()).toEqual([]);
  ann.clear();
  expect(localStorage).toHaveLength(0);
});

it('drops drafts of chats and agents that are gone', () => {
  const storage = new AccountStorage('ann');
  const kept = [
    message(null, null),
    message('agent', null),
    message('agent', 'agent'),
    message('agent', 'chat'),
  ];
  const lost = [
    message('agent', 'erased'),
    draftName(DraftKind.Answers, 'agent', 'erased'),
    message('deleted', 'deleted'),
  ];
  for (const name of [...kept, ...lost]) storage.set(name, 'text');
  const chats = { chat: { id: 'chat' } as ChatDto };

  dropLostDrafts(storage, [agent], {
    [MACHINE.id]: { ...initialMachineChats, chats, isLoaded: false },
  });
  expect(storage.names()).toHaveLength(6);
  dropLostDrafts(storage, [agent], {
    [MACHINE.id]: { ...initialMachineChats, chats, isLoaded: true },
  });
  expect(storage.names().toSorted()).toEqual(kept.toSorted());
});

it('forgets everything unsent together with an erased main chat', () => {
  const storage = new AccountStorage('ann');
  const machines = new ConnectedMachines((id) => dropDraftsOfChat(storage, id));
  const forget = vi.fn();
  const send = vi.fn();
  let listener!: MachineListener;
  machines.connect(MACHINE, (_machine, given) => {
    listener = given;
    return { send, forget, reconnect: () => {}, close: () => {} };
  });
  listener.onEvent({
    event: ChatEvent.Snapshot,
    data: {
      cursor: { storeId: 'store', seq: 1 },
      chats: [
        {
          id: 'agent',
          agentId: 'agent',
          latestRun: { id: 'run', status: RunStatus.Completed },
        } as ChatDto,
      ],
    },
  });
  machines.send(MACHINE.id, {
    command: 'send-message',
    data: { chatId: 'agent', message: { id: 'message', text: 'hi' } },
  });
  storage.set(message('agent', 'agent'), 'not finished');
  storage.set(message('agent', 'other'), 'kept');

  listener.onEvent({
    event: ChatEvent.ChatDeleted,
    data: { seq: 2, chatId: 'agent' },
  });
  expect(forget).toHaveBeenCalledWith(send.mock.calls[0]![0].id);
  expect(storage.names()).toEqual([message('agent', 'other')]);
});
