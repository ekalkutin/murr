import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { LinkCloseReason, LinkLimits } from '@murr/contracts/daemon/links';

import { MessageStream } from './message-stream.ts';
import { createChannelPair } from './testing/index.ts';

const LIMITS = { receiveBytes: 1024 * 1024, unsentBytes: 4 * 1024 * 1024 };

const listenTo = (stream: MessageStream) => {
  const onMessage = vi.fn<(message: unknown) => void>();
  const onClosed = vi.fn<(reason: LinkCloseReason) => void>();
  stream.listen({ onMessage, onClosed });
  return { onMessage, onClosed };
};

const connect = (machineLimits = LIMITS) => {
  const pair = createChannelPair();
  const device = new MessageStream(pair.device, LIMITS);
  const machine = new MessageStream(pair.machine, machineLimits);
  return { pair, device, machine };
};

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const settle = () => vi.advanceTimersByTimeAsync(0);

describe('messages', () => {
  it('splits a big message into small packets and joins it again', async () => {
    const { pair, device, machine } = connect();
    const { onMessage } = listenTo(machine);
    const big = { text: 'Мурр 🐈'.repeat(30_000) };
    device.send(big);
    device.send({ text: 'small' });
    await settle();

    expect(onMessage.mock.calls).toEqual([[big], [{ text: 'small' }]]);
    for (const packet of pair.device.sent)
      expect(packet.length).toBeLessThanOrEqual(LinkLimits.packetBytes);
  });

  it('keeps messages that come before anybody listens', async () => {
    const { device, machine } = connect();
    device.send(1);
    device.send(2);
    await settle();

    expect(await machine.next()).toBe(1);
    expect(listenTo(machine).onMessage).toHaveBeenCalledExactlyOnceWith(2);
  });

  it('waits while the network is slow and loses nothing', async () => {
    const { pair, device, machine } = connect();
    const { onMessage } = listenTo(machine);
    pair.hold();
    for (let index = 0; index < 20; index++)
      device.send({ index, text: 'x'.repeat(50_000) });
    const sentAtOnce = pair.device.sent.length;
    expect(sentAtOnce).toBeLessThan(12);

    for (let round = 0; round < 20; round++) {
      pair.release();
      pair.hold();
    }
    pair.release();
    await settle();
    expect(onMessage.mock.calls.map(([message]) => message)).toEqual(
      Array.from({ length: 20 }, (_, index) =>
        expect.objectContaining({ index }),
      ),
    );
  });

  it('closes instead of filling the memory for a side that does not read', async () => {
    const { pair, device } = connect();
    const { onClosed } = listenTo(device);
    pair.hold();
    for (let index = 0; index < 6; index++) device.send('x'.repeat(1_000_000));

    expect(onClosed).toHaveBeenCalledExactlyOnceWith(
      LinkCloseReason.Overflowed,
    );
  });
});

describe('a hostile side', () => {
  const attack = async (packets: readonly (readonly number[])[]) => {
    const { pair, machine } = connect({ ...LIMITS, receiveBytes: 100 });
    const result = listenTo(machine);
    for (const packet of packets) pair.device.send(new Uint8Array(packet));
    await settle();
    return result;
  };
  const text = (value: string) => [...new TextEncoder().encode(value)];

  it.each([
    ['a message over the limit', [[1, ...text(`"${'x'.repeat(200)}"`)]]],
    [
      'parts that are over the limit together',
      Array.from({ length: 5 }, () => [0, ...text('x'.repeat(30))]),
    ],
    ['empty parts without an end', [[0]]],
    ['something that is not JSON', [[1, ...text('{"a":')]]],
    ['bytes that are not UTF-8', [[1, 34, 0xff, 34]]],
    ['an empty message', [[1]]],
  ])('is cut off after %s', async (_, packets) => {
    const { onMessage, onClosed } = await attack(packets);

    expect(onMessage).not.toHaveBeenCalled();
    expect(onClosed).toHaveBeenCalledExactlyOnceWith(
      LinkCloseReason.ProtocolViolated,
    );
  });

  it('cannot pile up messages that nobody has asked for', async () => {
    const { pair, machine } = connect();
    for (let index = 0; index < 20; index++)
      pair.device.send(new Uint8Array([1, 49]));
    await settle();

    expect(machine.closeReason).toBe(LinkCloseReason.ProtocolViolated);
  });

  it('cannot invent a reason', async () => {
    const { onClosed } = await attack([[4, ...text('<script>')]]);
    expect(onClosed).toHaveBeenCalledExactlyOnceWith(LinkCloseReason.Lost);
  });

  it('may send a packet of an unknown kind', async () => {
    const { onMessage, onClosed } = await attack([
      [],
      [77, 1, 2],
      [1, ...text('1')],
    ]);
    expect(onMessage).toHaveBeenCalledExactlyOnceWith(1);
    expect(onClosed).not.toHaveBeenCalled();
  });
});

describe('a silent channel', () => {
  it('stays open while nobody has anything to say', async () => {
    const { device, machine } = connect();
    await vi.advanceTimersByTimeAsync(10 * 60_000);

    expect([device.closeReason, machine.closeReason]).toEqual([null, null]);
  });

  it('is closed by both sides, although the transport says nothing', async () => {
    const { pair, device, machine } = connect();
    await vi.advanceTimersByTimeAsync(5_000);
    pair.goSilent();
    await vi.advanceTimersByTimeAsync(14_000);

    expect(device.closeReason).toBe(LinkCloseReason.Silent);
    expect(machine.closeReason).toBe(LinkCloseReason.Silent);
  });

  it('is noticed sooner when asked', async () => {
    const { pair, device } = connect();
    device.checkAlive(2_500);
    await vi.advanceTimersByTimeAsync(3_000);
    expect(device.closeReason).toBeNull();

    pair.goSilent();
    device.checkAlive(2_500);
    await vi.advanceTimersByTimeAsync(2_500);
    expect(device.closeReason).toBe(LinkCloseReason.Silent);
  });

  it.each([
    ['stays open if the other side answers', false, null],
    ['is closed soon if it does not', true, LinkCloseReason.Silent],
  ])('after a sleep %s', async (_, isSilent, reason) => {
    const { pair, device } = connect();
    await vi.advanceTimersByTimeAsync(1_000);
    if (isSilent) pair.goSilent();
    const wokenAt = performance.now() + 60 * 60_000;
    const clock = vi.spyOn(performance, 'now').mockReturnValue(wokenAt);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(device.closeReason).toBeNull();

    clock.mockReturnValue(wokenAt + 4_000);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(device.closeReason).toBe(reason);
    clock.mockRestore();
  });
});

describe('closing', () => {
  it('tells the other side why', async () => {
    const { device, machine } = connect();
    const { onClosed } = listenTo(device);
    machine.close(LinkCloseReason.ChatsUnavailable);
    await settle();

    expect(onClosed).toHaveBeenCalledExactlyOnceWith(
      LinkCloseReason.ChatsUnavailable,
    );
  });

  it('fails the one who waits for a message', async () => {
    const { device, machine } = connect();
    const message = expect(device.next()).rejects.toThrow('closed');
    machine.close();
    await message;
    await expect(device.next()).rejects.toThrow('closed');
  });

  it('leaves no timers behind', async () => {
    const { device } = connect();
    device.checkAlive(2_500);
    device.close();
    await settle();
    expect(vi.getTimerCount()).toBe(0);
  });
});
