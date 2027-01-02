import type { DataChannel, PeerConnection } from 'node-datachannel';

import type { PacketChannel, PacketListener } from '@murr/link';

const DRAINED_BYTES = 64 * 1024;
/** Чтобы успел уйти последний пакет. */
export const CLOSING_MS = 500;

/** Пакеты, пришедшие до `listen()`, ждут его. */
export const toPacketChannel = (
  peer: PeerConnection,
  channel: DataChannel,
): PacketChannel & { closed: () => void } => {
  let listener: PacketListener | null = null;
  let isClosed = false;
  const early: Uint8Array[] = [];

  const closed = () => {
    if (isClosed) return;
    isClosed = true;
    listener?.onClosed();
  };
  channel.onMessage((data) => {
    // Текстом этот протокол не пользуется.
    if (isClosed || typeof data === 'string') return;
    const packet = new Uint8Array(data);
    if (listener) listener.onPacket(packet);
    else early.push(packet);
  });
  channel.onClosed(closed);
  channel.onError(closed);
  channel.setBufferedAmountLowThreshold(DRAINED_BYTES);
  channel.onBufferedAmountLow(() => listener?.onDrained());

  return {
    closed,
    listen: (next) => {
      listener = next;
      for (const packet of early.splice(0)) next.onPacket(packet);
      if (isClosed) next.onClosed();
    },
    send: (packet) => {
      channel.sendMessageBinary(packet);
    },
    bufferedBytes: () => (isClosed ? 0 : channel.bufferedAmount()),
    close: () => {
      closed();
      setTimeout(() => peer.close(), CLOSING_MS);
    },
  };
};
