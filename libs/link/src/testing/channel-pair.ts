import type { PacketChannel, PacketListener } from '../packet-channel.ts';

type End = PacketChannel & Readonly<{ sent: Uint8Array[] }>;

export type ChannelPair = Readonly<{
  device: End;
  machine: End;
  /** Loses every packet from now on, and neither side is told. */
  goSilent: () => void;
  /** Keeps what is sent in the buffer, as a slow network does. */
  hold: () => void;
  release: () => void;
}>;

/** Two ends of one channel in memory. */
export const createChannelPair = (): ChannelPair => {
  let isSilent = false;
  let isHeld = false;
  let isClosed = false;
  const listeners: [PacketListener | null, PacketListener | null] = [
    null,
    null,
  ];
  const waiting: [Uint8Array[], Uint8Array[]] = [[], []];

  const flush = () => {
    for (const side of [0, 1] as const) {
      const listener = listeners[side];
      if (!listener || isHeld) continue;
      for (const packet of waiting[side].splice(0)) listener.onPacket(packet);
      listeners[1 - side]?.onDrained();
    }
  };
  const createEnd = (side: 0 | 1): End => {
    const sent: Uint8Array[] = [];
    const other = (1 - side) as 0 | 1;
    return {
      sent,
      listen: (listener) => {
        listeners[side] = listener;
        queueMicrotask(flush);
      },
      send: (packet) => {
        if (isClosed) throw new Error('The channel is closed');
        sent.push(packet);
        if (isSilent) return;
        waiting[other].push(packet);
        queueMicrotask(flush);
      },
      bufferedBytes: () =>
        isHeld
          ? waiting[other].reduce((sum, { length }) => sum + length, 0)
          : 0,
      close: () => {
        if (isClosed) return;
        isClosed = true;
        queueMicrotask(() => {
          flush();
          listeners[side]?.onClosed();
          if (!isSilent) listeners[other]?.onClosed();
        });
      },
    };
  };

  return {
    device: createEnd(0),
    machine: createEnd(1),
    goSilent: () => {
      isSilent = true;
    },
    hold: () => {
      isHeld = true;
    },
    release: () => {
      isHeld = false;
      flush();
    },
  };
};
