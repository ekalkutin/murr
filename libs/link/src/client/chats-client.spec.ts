import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import {
  ChatCommand,
  ChatEvent,
  CHATS_PROTOCOL_VERSION,
  ChatsErrorCode,
  type ChatCommandDto,
  type ChatEventDto,
} from '@murr/contracts/daemon/chats';

import { MessageStream } from '../message-stream.ts';
import { createChannelPair } from '../testing/index.ts';

import { ChatsClient } from './chats-client.ts';
import { LinkProblem } from './link-failure.ts';
import type { LinkState } from './machine-link.ts';

const LIMITS = { receiveBytes: 1_000_000, unsentBytes: 1_000_000 };

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const wait = (ms = 0) => vi.advanceTimersByTimeAsync(ms);

/** The machine answers only what a test tells it to. */
const createClient = () => {
  const received: ChatCommandDto[] = [];
  const events: ChatEventDto[] = [];
  const states: LinkState[] = [];
  let machine: MessageStream;
  const client = new ChatsClient(
    async () => {
      const pair = createChannelPair();
      machine = new MessageStream(pair.machine, LIMITS);
      machine.listen({
        onMessage: (command) => received.push(command as ChatCommandDto),
        onClosed: () => {},
      });
      return new MessageStream(pair.device, LIMITS);
    },
    {
      onEvent: (event) => events.push(event),
      onState: (state) => states.push(state),
    },
  );
  const answer = async (event: unknown) => {
    machine.send(event);
    await wait();
  };
  const accept = (commandId: string) =>
    answer({ event: ChatEvent.CommandAccepted, data: { commandId } });
  const reconnect = async () => {
    received.length = 0;
    machine.close();
    await wait(1_000);
  };
  return { client, received, events, states, answer, accept, reconnect };
};

const stopRun = (): ChatCommandDto => ({
  id: crypto.randomUUID(),
  command: ChatCommand.StopRun,
  data: { runId: crypto.randomUUID() },
});
const loadItems = (beforePosition: number | null): ChatCommandDto => ({
  id: crypto.randomUUID(),
  command: ChatCommand.LoadItems,
  data: { chatId: crypto.randomUUID(), beforePosition },
});
const snapshot = (seq: number) => ({
  event: ChatEvent.Snapshot,
  data: { cursor: { storeId: crypto.randomUUID(), seq }, chats: [] },
});

it('subscribes first and sends commands after everything it has missed', async () => {
  const { client, received, accept } = createClient();
  const command = stopRun();
  client.send(command);
  client.start();
  await wait();

  expect(received).toEqual([
    expect.objectContaining({
      command: ChatCommand.Subscribe,
      data: { protocolVersion: CHATS_PROTOCOL_VERSION, cursor: null },
    }),
  ]);
  await accept(received[0]!.id);
  expect(received.slice(1)).toEqual([command]);
  client.stop();
});

it('goes on from the last change after a break', async () => {
  const { client, received, answer, accept, reconnect } = createClient();
  client.start();
  await wait();
  const first = snapshot(5);
  await answer(first);
  await accept(received[0]!.id);
  await answer({
    event: ChatEvent.ChatDeleted,
    data: { seq: 9, chatId: crypto.randomUUID() },
  });
  await reconnect();

  expect(received[0]!.data).toEqual({
    protocolVersion: CHATS_PROTOCOL_VERSION,
    cursor: { ...first.data.cursor, seq: 9 },
  });
  client.stop();
});

it('repeats only commands without an answer, with the same id', async () => {
  const { client, received, accept, answer, reconnect } = createClient();
  client.start();
  await wait();
  await accept(received[0]!.id);
  const [accepted, rejected, lost, forgotten] = [
    stopRun(),
    stopRun(),
    stopRun(),
    stopRun(),
  ];
  for (const command of [accepted, rejected, lost, forgotten])
    client.send(command);
  await wait();
  await accept(accepted.id);
  await answer({
    event: ChatEvent.CommandRejected,
    data: {
      commandId: rejected.id,
      code: Object.values(ChatsErrorCode)[0],
    },
  });
  client.forget(forgotten.id);

  await reconnect();
  await accept(received[0]!.id);
  expect(received.slice(1)).toEqual([lost]);
  client.stop();
});

it('does not ask for an older page after a snapshot', async () => {
  const { client, received, accept, answer, reconnect } = createClient();
  client.start();
  await wait();
  await accept(received[0]!.id);
  const [latest, older] = [loadItems(null), loadItems(40)];
  client.send(latest);
  client.send(older);

  await reconnect();
  await answer(snapshot(1));
  await accept(received[0]!.id);
  expect(received.slice(1)).toEqual([latest]);
  client.stop();
});

it('skips what it does not understand', async () => {
  const { client, events, answer } = createClient();
  client.start();
  await wait();
  await answer({ event: 'from-the-future', data: {} });
  await answer(snapshot(1));

  expect(events.map(({ event }) => event)).toEqual([ChatEvent.Snapshot]);
  client.stop();
});

it('tells which side has to be updated', async () => {
  const { client, received, states, answer } = createClient();
  client.start();
  await wait();
  await answer({
    event: ChatEvent.ProtocolUnsupported,
    data: {
      commandId: received[0]!.id,
      protocolVersion: CHATS_PROTOCOL_VERSION - 1,
    },
  });

  expect(states.at(-1)).toMatchObject({
    failure: { problem: LinkProblem.MachineOutdated },
  });
  client.stop();
});

it('does not save the memory again once the machine has saved it', async () => {
  const { client, received, accept, answer, reconnect } = createClient();
  client.start();
  await wait();
  await answer(snapshot(5));
  await accept(received[0]!.id);
  const id = crypto.randomUUID();
  const data = {
    agentId: crypto.randomUUID(),
    file: 'MEMORY.md',
    text: 'Likes tea',
    baseHash: null,
  };
  client.send({ id, command: ChatCommand.SaveMemory, data });
  await answer({
    event: ChatEvent.MemorySaved,
    data: { commandId: id, hash: 'abc' },
  });
  await reconnect();
  await accept(received[0]!.id);

  expect(received).toHaveLength(1);
  // The memory has no place among the changes of the chats.
  expect(received[0]!.data).toMatchObject({ cursor: { seq: 5 } });
  client.stop();
});

it('keeps its place in the chats when the MCP servers have changed', async () => {
  const { client, received, accept, answer, reconnect } = createClient();
  client.start();
  await wait();
  await answer(snapshot(5));
  await accept(received[0]!.id);
  await answer({ event: ChatEvent.McpServersChanged, data: { servers: [] } });
  await reconnect();

  expect(received[0]!.data).toMatchObject({ cursor: { seq: 5 } });
  client.stop();
});
