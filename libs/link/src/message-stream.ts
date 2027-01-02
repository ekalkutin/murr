import {
  LinkCloseReason,
  LinkHeartbeat,
  LinkLimits,
} from '@murr/contracts/daemon/links';

import type { Bytes } from './base64.ts';
import type { PacketChannel } from './packet-channel.ts';

/** The first byte of a packet. */
const PacketKind = {
  /** A part of a message, more will follow. */
  Part: 0,
  /** The last part of a message, or the whole of it. */
  End: 1,
  Ping: 2,
  Pong: 3,
  /** Carries a `LinkCloseReason`. */
  Bye: 4,
} as const;
type PacketKind = (typeof PacketKind)[keyof typeof PacketKind];

/** Little enough for a ping to get through within a second on a slow network. */
const BUFFER_BYTES = 128 * 1024;
const TICK_MS = 1_000;
/** A timer this late means that the page or the computer was asleep. */
const SLEEP_MS = 5_000;
const WAKE_LIMIT_MS = 3_000;
/** The other side waits for an answer at this point, so more is an attack. */
const UNREAD_MESSAGES = 16;

type Limits = Readonly<{ receiveBytes: number; unsentBytes: number }>;

type Listener = Readonly<{
  onMessage: (message: unknown) => void;
  onClosed: (reason: LinkCloseReason) => void;
}>;

const KNOWN_REASONS: ReadonlySet<string> = new Set(
  Object.values(LinkCloseReason),
);

const packetOf = (kind: PacketKind, content?: Uint8Array): Bytes => {
  const packet = new Uint8Array(1 + (content?.length ?? 0));
  packet[0] = kind;
  if (content) packet.set(content, 1);
  return packet;
};

/**
 * Sends JSON of any size over a channel of small packets and notices when the
 * other side has gone silent: WebRTC itself may call such a channel connected.
 */
export class MessageStream {
  private listener: Listener | null = null;
  private unread: unknown[] = [];
  private waiting: PromiseWithResolvers<unknown> | null = null;
  private closedWith: LinkCloseReason | null = null;

  private readonly outgoing: { bytes: Uint8Array; offset: number }[] = [];
  private unsentBytes = 0;
  private parts: Uint8Array[] = [];
  private partsBytes = 0;

  private receivedAt = performance.now();
  private receivedPackets = 0;
  private pingedAt = performance.now();
  private tickedAt = performance.now();
  private readonly timer: ReturnType<typeof setInterval>;
  private readonly checks = new Set<ReturnType<typeof setTimeout>>();

  private readonly channel: PacketChannel;
  private limits: Limits;

  constructor(channel: PacketChannel, limits: Limits) {
    this.channel = channel;
    this.limits = limits;
    this.timer = setInterval(() => this.tick(), TICK_MS);
    channel.listen({
      onPacket: (packet) => this.receive(packet),
      onDrained: () => this.flush(),
      onClosed: () => this.finish(LinkCloseReason.Lost),
    });
  }

  public get closeReason(): LinkCloseReason | null {
    return this.closedWith;
  }

  /** How long the other side has been silent. */
  public get silenceMs(): number {
    return performance.now() - this.receivedAt;
  }

  public allow(limits: Limits): void {
    this.limits = limits;
  }

  /** The next message. For the time before `listen()`. */
  public async next(): Promise<unknown> {
    if (this.unread.length > 0) return this.unread.shift();
    if (this.closedWith) throw new Error(`The link closed: ${this.closedWith}`);
    this.waiting = Promise.withResolvers();
    return this.waiting.promise;
  }

  public listen(listener: Listener): void {
    this.listener = listener;
    for (const message of this.unread.splice(0)) listener.onMessage(message);
    if (this.closedWith) listener.onClosed(this.closedWith);
  }

  public send(message: unknown): void {
    if (this.closedWith) return;
    const bytes = new TextEncoder().encode(JSON.stringify(message));
    this.unsentBytes += bytes.length;
    if (this.unsentBytes > this.limits.unsentBytes)
      return this.close(LinkCloseReason.Overflowed);
    this.outgoing.push({ bytes, offset: 0 });
    this.flush();
  }

  public close(reason: LinkCloseReason = LinkCloseReason.Done): void {
    if (this.closedWith) return;
    this.sendPacket(packetOf(PacketKind.Bye, new TextEncoder().encode(reason)));
    this.finish(reason);
  }

  /** Asks the other side to answer and closes the channel if it does not. */
  public checkAlive(withinMs: number): void {
    if (this.closedWith) return;
    const { receivedPackets } = this;
    this.ping(performance.now());
    const check = setTimeout(() => {
      this.checks.delete(check);
      if (this.receivedPackets === receivedPackets)
        this.finish(LinkCloseReason.Silent);
    }, withinMs);
    this.checks.add(check);
  }

  private tick(): void {
    const now = performance.now();
    const isAwakened = now - this.tickedAt > SLEEP_MS;
    this.tickedAt = now;
    // What came meanwhile may not have been read yet.
    if (isAwakened) {
      this.receivedAt = Math.max(
        this.receivedAt,
        now - LinkHeartbeat.silenceLimitMs + WAKE_LIMIT_MS,
      );
      return this.ping(now);
    }
    if (now - this.receivedAt > LinkHeartbeat.silenceLimitMs)
      return this.finish(LinkCloseReason.Silent);
    if (now - this.pingedAt >= LinkHeartbeat.pingIntervalMs) this.ping(now);
  }

  private ping(now: number): void {
    this.pingedAt = now;
    this.sendPacket(packetOf(PacketKind.Ping));
  }

  private receive(packet: Uint8Array): void {
    if (this.closedWith) return;
    this.receivedAt = performance.now();
    this.receivedPackets++;
    const content = packet.subarray(1);
    switch (packet[0]) {
      case PacketKind.Ping:
        // Answers wait in the buffer too, so a flood of pings must not fill it.
        if (this.channel.bufferedBytes() < BUFFER_BYTES)
          this.sendPacket(packetOf(PacketKind.Pong));
        return;
      case PacketKind.Pong:
        return;
      case PacketKind.Bye: {
        const reason = new TextDecoder().decode(content);
        return this.finish(
          KNOWN_REASONS.has(reason)
            ? (reason as LinkCloseReason)
            : LinkCloseReason.Lost,
        );
      }
      case PacketKind.Part:
      case PacketKind.End:
        return this.join(content, packet[0] === PacketKind.End);
      default:
        // A newer side may have packets that this one can do without.
        return;
    }
  }

  private join(content: Uint8Array, isLast: boolean): void {
    this.partsBytes += content.length;
    const isEndless = content.length === 0 && !isLast;
    if (isEndless || this.partsBytes > this.limits.receiveBytes)
      return this.close(LinkCloseReason.ProtocolViolated);
    // The transport may use the same memory for the next packet.
    this.parts.push(content.slice());
    if (!isLast) return;

    const bytes = new Uint8Array(this.partsBytes);
    let offset = 0;
    for (const part of this.parts) {
      bytes.set(part, offset);
      offset += part.length;
    }
    this.parts = [];
    this.partsBytes = 0;

    let message: unknown;
    try {
      message = JSON.parse(
        new TextDecoder('utf-8', { fatal: true }).decode(bytes),
      );
    } catch {
      return this.close(LinkCloseReason.ProtocolViolated);
    }
    this.deliver(message);
  }

  private deliver(message: unknown): void {
    if (this.listener) return this.listener.onMessage(message);
    if (this.waiting) {
      this.waiting.resolve(message);
      this.waiting = null;
      return;
    }
    if (this.unread.length >= UNREAD_MESSAGES)
      return this.close(LinkCloseReason.ProtocolViolated);
    this.unread.push(message);
  }

  private flush(): void {
    while (!this.closedWith && this.channel.bufferedBytes() < BUFFER_BYTES) {
      const [message] = this.outgoing;
      if (!message) return;
      const end = message.offset + LinkLimits.packetBytes - 1;
      const content = message.bytes.subarray(message.offset, end);
      const isLast = end >= message.bytes.length;
      message.offset = end;
      this.unsentBytes -= content.length;
      if (isLast) this.outgoing.shift();
      this.sendPacket(
        packetOf(isLast ? PacketKind.End : PacketKind.Part, content),
      );
    }
  }

  private sendPacket(packet: Bytes): void {
    try {
      this.channel.send(packet);
    } catch {
      // The channel is closing and will say so itself.
    }
  }

  private finish(reason: LinkCloseReason): void {
    if (this.closedWith) return;
    this.closedWith = reason;
    clearInterval(this.timer);
    for (const check of this.checks) clearTimeout(check);
    this.outgoing.length = 0;
    this.parts = [];
    this.channel.close();
    this.waiting?.reject(new Error(`The link closed: ${reason}`));
    this.listener?.onClosed(reason);
  }
}
