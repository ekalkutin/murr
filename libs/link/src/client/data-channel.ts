import type { PacketChannel } from '../packet-channel.ts';

const DRAINED_BYTES = 64 * 1024;
/** Lets the last packet out. */
const CLOSING_MS = 500;

/** Wraps an open channel of the browser. Closes its connection too. */
export const toPacketChannel = (
  connection: RTCPeerConnection,
  channel: RTCDataChannel,
): PacketChannel => ({
  listen: ({ onPacket, onDrained, onClosed }) => {
    let isClosed = false;
    const close = () => {
      if (isClosed) return;
      isClosed = true;
      onClosed();
    };
    channel.bufferedAmountLowThreshold = DRAINED_BYTES;
    channel.onbufferedamountlow = onDrained;
    channel.onmessage = ({ data }: MessageEvent<unknown>) => {
      if (data instanceof ArrayBuffer) onPacket(new Uint8Array(data));
    };
    channel.onclose = close;
    channel.onerror = close;
    connection.onconnectionstatechange = () => {
      if (['failed', 'closed'].includes(connection.connectionState)) close();
    };
  },
  send: (packet) => channel.send(packet),
  bufferedBytes: () => channel.bufferedAmount,
  close: () => {
    channel.close();
    setTimeout(() => connection.close(), CLOSING_MS);
  },
});
