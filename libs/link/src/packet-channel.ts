import type { Bytes } from './base64.ts';

export type PacketListener = Readonly<{
  onPacket: (packet: Uint8Array) => void;
  /** Everything sent before has left, or nearly everything. */
  onDrained: () => void;
  /** Once, also after `close()` of this side. */
  onClosed: () => void;
}>;

/**
 * An open transport: a data channel of WebRTC or a local socket. Keeps the order
 * and the bounds of packets and loses none until it closes.
 */
export type PacketChannel = Readonly<{
  /** Called once. Packets that came earlier are passed on first. */
  listen: (listener: PacketListener) => void;
  send: (packet: Bytes) => void;
  /** What has been sent, but has not left yet. */
  bufferedBytes: () => number;
  /** Sends what is buffered first, if it still can. */
  close: () => void;
}>;
