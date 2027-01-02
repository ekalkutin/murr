// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';

import {
  ChatCommand,
  ChatEvent,
  ChatsErrorCode,
  type ChatCommandDto,
} from '@murr/contracts/daemon/chats';

import { AccountStorage } from '../../../shared/session';

import { RequestRefusal } from './agent-requests';
import type { MachineListener } from './chats-source';
import { ConnectedMachines } from './connected-machines';

const agentId = crypto.randomUUID();
const SAVE = { agentId, file: 'MEMORY.md', text: 'likes tea', baseHash: null };

const open = () => {
  const machines = new ConnectedMachines(new AccountStorage('ann'));
  const send = vi.fn<(command: ChatCommandDto) => void>();
  const forget = vi.fn<(commandId: string) => void>();
  let listener!: MachineListener;
  machines.connect({ id: 'machine', publicKey: 'key' }, (_machine, given) => {
    listener = given;
    return { send, forget, reconnect: () => {}, close: () => {} };
  });
  const sentId = () => send.mock.lastCall![0].id;
  return { machines, send, forget, onEvent: listener.onEvent, sentId };
};

it('keeps the memory out of the chats and of the browser', async () => {
  const { machines, onEvent, sentId } = open();
  const before = machines.get();
  const saved = machines.askMachine('machine', ChatCommand.SaveMemory, SAVE);
  onEvent({
    event: ChatEvent.MemorySaved,
    data: { commandId: sentId(), hash: '1' },
  });
  await expect(saved).resolves.toMatchObject({ hash: '1' });
  expect(machines.get()).toBe(before);
  expect(JSON.stringify(localStorage)).not.toContain('tea');
});

it('tells why the machine refused', async () => {
  const { machines, onEvent, sentId } = open();
  const saved = machines.askMachine('machine', ChatCommand.SaveMemory, SAVE);
  onEvent({
    event: ChatEvent.CommandRejected,
    data: { commandId: sentId(), code: ChatsErrorCode.MemoryChanged },
  });
  await expect(saved).rejects.toEqual(
    new RequestRefusal(ChatsErrorCode.MemoryChanged),
  );
});

it('does not ask again for what nobody waits for', () => {
  const { machines, forget, sentId } = open();
  const controller = new AbortController();
  void machines.askMachine(
    'machine',
    ChatCommand.ListMemory,
    { agentId },
    controller.signal,
  );
  controller.abort();
  expect(forget).toHaveBeenCalledExactlyOnceWith(sentId());
});
