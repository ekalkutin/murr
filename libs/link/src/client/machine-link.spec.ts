import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { LinkCloseReason } from '@murr/contracts/daemon/links';

import { MessageStream } from '../message-stream.ts';
import { createChannelPair, type ChannelPair } from '../testing/index.ts';

import { LinkFailed, LinkProblem } from './link-failure.ts';
import { LinkStatus, MachineLink, type LinkState } from './machine-link.ts';

const LIMITS = { receiveBytes: 1_000_000, unsentBytes: 1_000_000 };

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const createLink = () => {
  const states: LinkState[] = [];
  const pairs: ChannelPair[] = [];
  const machines: MessageStream[] = [];
  const connect = async () => {
    const pair = createChannelPair();
    pairs.push(pair);
    machines.push(new MessageStream(pair.machine, LIMITS));
    return new MessageStream(pair.device, LIMITS);
  };
  const dial = vi.fn<(signal: AbortSignal) => Promise<MessageStream>>(connect);
  const onMessage = vi.fn<(message: unknown) => void>();
  const link = new MachineLink(dial, {
    onState: (state) => states.push(state),
    onStream: () => {},
    onMessage,
  });
  return { link, dial, states, pairs, machines, onMessage };
};
const statuses = (states: readonly LinkState[]) =>
  states.map(({ status }) => status);
const wait = (ms = 0) => vi.advanceTimersByTimeAsync(ms);

it('connects again after a break', async () => {
  const { link, dial, states, machines, onMessage } = createLink();
  link.start();
  await wait();
  machines[0]!.send('hello');
  await wait();
  machines[0]!.close();
  await wait(1_000);

  expect(dial).toHaveBeenCalledTimes(2);
  expect(onMessage).toHaveBeenCalledExactlyOnceWith('hello');
  expect(statuses(states)).toEqual([
    LinkStatus.Connecting,
    LinkStatus.Online,
    LinkStatus.Reconnecting,
    LinkStatus.Online,
  ]);
  link.stop();
});

it('tells the reason after the second failure and goes on trying', async () => {
  const { link, dial, states } = createLink();
  const failure = {
    problem: LinkProblem.NoDirectPath,
    reason: 'device-nat-strict',
    machineUdpPort: null,
    isLocalNetworkDenied: false,
  } as const;
  dial.mockRejectedValueOnce(new LinkFailed(failure));
  dial.mockRejectedValueOnce(new LinkFailed(failure));
  link.start();
  await wait(3_000);

  expect(states).toEqual([
    { status: LinkStatus.Connecting },
    { status: LinkStatus.Offline, failure },
    { status: LinkStatus.Online },
  ]);
  link.stop();
});

it.each([
  LinkProblem.MachineNotVerified,
  LinkProblem.SignedOut,
  LinkProblem.MachineOffline,
])('tells at once about %s', async (problem) => {
  const { link, dial, states } = createLink();
  dial.mockRejectedValueOnce(new LinkFailed(problem));
  link.start();
  await wait();

  expect(states.at(-1)).toEqual({
    status: LinkStatus.Offline,
    failure: { problem },
  });
  link.stop();
});

it('does not bother the server when it will not help', async () => {
  const { link, dial } = createLink();
  dial.mockRejectedValue(new LinkFailed(LinkProblem.MachineNotVerified));
  link.start();
  await wait(50_000);
  expect(dial).toHaveBeenCalledOnce();

  link.retry();
  await wait();
  expect(dial).toHaveBeenCalledTimes(2);
  link.stop();
});

it('slows down while there is no path', async () => {
  const { link, dial } = createLink();
  dial.mockRejectedValue(new LinkFailed(LinkProblem.ServerUnreachable));
  link.start();
  await wait(10 * 60_000);

  expect(dial.mock.calls.length).toBeGreaterThan(40);
  expect(dial.mock.calls.length).toBeLessThan(100);
  link.stop();
});

it('notices a dead channel when the page comes back', async () => {
  const { link, dial, pairs } = createLink();
  link.start();
  await wait();
  pairs[0]!.goSilent();
  link.check();
  await wait(3_500);

  expect(dial).toHaveBeenCalledTimes(2);
  link.stop();
});

it('knows why the machine has closed the channel', async () => {
  const { link, states, machines } = createLink();
  link.start();
  await wait();
  machines[0]!.close(LinkCloseReason.DeviceRefused);
  await wait();

  expect(states.at(-1)).toMatchObject({
    failure: { problem: LinkProblem.DeviceRefused },
  });
  link.stop();
});

it('closes a stream that was ready only after the stop', async () => {
  const { link, dial, states } = createLink();
  const late = Promise.withResolvers<MessageStream>();
  dial.mockReturnValueOnce(late.promise);
  link.start();
  link.stop();
  const stream = new MessageStream(createChannelPair().device, LIMITS);
  late.resolve(stream);
  await wait(60_000);

  expect(stream.closeReason).toBe(LinkCloseReason.Done);
  expect(statuses(states)).toEqual([LinkStatus.Connecting]);
  expect(dial).toHaveBeenCalledOnce();
  expect(vi.getTimerCount()).toBe(0);
});

it('does not wait for an attempt that began in another network', async () => {
  const { link, dial, states } = createLink();
  const stuck = Promise.withResolvers<MessageStream>();
  dial.mockReturnValueOnce(stuck.promise);
  link.start();
  await wait(1_000);
  link.check();
  link.retry();
  expect(dial).toHaveBeenCalledOnce();

  link.changeNetwork();
  await wait();
  expect(dial.mock.calls[0]![0].aborted).toBe(true);
  expect(dial).toHaveBeenCalledTimes(2);
  expect(statuses(states)).toEqual([LinkStatus.Connecting, LinkStatus.Online]);

  const late = new MessageStream(createChannelPair().device, LIMITS);
  stuck.resolve(late);
  await wait();
  expect(late.closeReason).toBe(LinkCloseReason.Done);
  link.stop();
});

it('only checks an open link in a new network', async () => {
  const { link, dial, pairs } = createLink();
  link.start();
  await wait();
  link.changeNetwork();
  await wait(5_000);
  expect(dial).toHaveBeenCalledOnce();

  pairs[0]!.goSilent();
  link.changeNetwork();
  await wait(3_500);
  expect(dial).toHaveBeenCalledTimes(2);
  link.stop();
});

it('does not start by itself after the stop', async () => {
  const { link, dial } = createLink();
  link.start();
  await wait();
  link.stop();
  link.changeNetwork();
  await wait(60_000);
  expect(dial).toHaveBeenCalledOnce();
});
