import { setTimeout as sleep } from 'node:timers/promises';

import { PeerConnection, type DataChannel } from 'node-datachannel';

import {
  FILE_CHANNEL_PREFIX,
  type ClientMessage,
  type DaemonMessage,
  type JournalEvent,
  type RoutedSignal,
  type Signal,
} from './protocol.ts';

const signalingUrl = process.env.SIGNALING_URL ?? 'ws://localhost:8787';
const daemonId = process.env.DAEMON_ID ?? 'dev';
const udpPort = Number(process.env.UDP_PORT ?? 40000);
const externalIp = process.env.EXTERNAL_IP;

const CLIENT_TIMEOUT_MS = 15_000;
const FILE_CHUNK_BYTES = 64 * 1024;
const FILE_BUFFER_BYTES = 1024 * 1024;

const journal: JournalEvent[] = [];
const handledCommands = new Set<string>();
const subscribers = new Set<DataChannel>();
const peers = new Map<string, PeerConnection>();

const send = (channel: DataChannel, message: DaemonMessage) => {
  if (channel.isOpen()) channel.sendMessage(JSON.stringify(message));
};

const broadcast = (message: DaemonMessage) => {
  for (const channel of subscribers) send(channel, message);
};

const append = (event: Omit<JournalEvent, 'seq'>) => {
  const stored = { seq: journal.length + 1, ...event };
  journal.push(stored);
  broadcast({ type: 'event', event: stored });
};

const runAgent = async (replies: number) => {
  for (let reply = 1; reply <= replies; reply++) {
    const words = `Ответ ${reply} из ${replies} готов`.split(' ');
    for (const word of words) {
      broadcast({ type: 'delta', text: `${word} ` });
      await sleep(20);
    }
    append({ author: 'agent', text: words.join(' ') });
  }
};

const handleMessage = (channel: DataChannel, message: ClientMessage) => {
  switch (message.type) {
    case 'hello':
      for (const event of journal.slice(message.lastSeq))
        send(channel, { type: 'event', event });
      subscribers.add(channel);
      return;
    case 'send':
      if (handledCommands.has(message.commandId)) return;
      handledCommands.add(message.commandId);
      append({
        author: 'account',
        text: message.text,
        commandId: message.commandId,
      });
      void runAgent(message.replies);
      return;
    case 'ping':
      send(channel, {
        type: 'pong',
        sentAt: message.sentAt,
        daemonMemoryMb: Math.round(process.memoryUsage().rss / 2 ** 20),
      });
  }
};

const streamFile = (channel: DataChannel, size: number) => {
  const chunk = Buffer.alloc(FILE_CHUNK_BYTES);
  let offset = 0;
  const pump = () => {
    while (offset < size && channel.bufferedAmount() < FILE_BUFFER_BYTES) {
      // The receiver checks the order of chunks by this number.
      chunk.writeUInt32BE(offset / FILE_CHUNK_BYTES);
      channel.sendMessageBinary(
        chunk.subarray(0, Math.min(FILE_CHUNK_BYTES, size - offset)),
      );
      offset += FILE_CHUNK_BYTES;
    }
  };
  channel.setBufferedAmountLowThreshold(FILE_BUFFER_BYTES / 4);
  channel.onBufferedAmountLow(pump);
  pump();
};

const serveClient = (clientId: string, signal: (signal: Signal) => void) => {
  const peer = new PeerConnection(clientId, {
    iceServers: [],
    enableIceUdpMux: true,
    portRangeBegin: udpPort,
    portRangeEnd: udpPort,
  });
  const channels: DataChannel[] = [];
  let lastSeenAt = Infinity;

  const close = () => {
    if (!peers.delete(clientId)) return;
    clearInterval(watchdog);
    for (const channel of channels) subscribers.delete(channel);
    peer.close();
    console.log(`${clientId} closed, ${peers.size} left`);
  };
  const watchdog = setInterval(() => {
    if (Date.now() - lastSeenAt > CLIENT_TIMEOUT_MS) close();
  }, 1000);

  peer.onLocalDescription((sdp, type) =>
    signal({ type: 'description', sdpType: type as 'answer', sdp }),
  );
  peer.onLocalCandidate((candidate, mid) => {
    signal({ type: 'candidate', candidate, mid });
    const fields = candidate.split(' ');
    if (externalIp && !fields[4]?.includes(':')) {
      fields[4] = externalIp;
      signal({ type: 'candidate', candidate: fields.join(' '), mid });
    }
  });
  peer.onStateChange((state) => {
    console.log(`${clientId} ${state}`);
    if (state === 'closed' || state === 'failed') close();
  });
  peer.onDataChannel((channel) => {
    channels.push(channel);
    const label = channel.getLabel();
    if (label.startsWith(FILE_CHANNEL_PREFIX)) {
      const size = Number(label.slice(FILE_CHANNEL_PREFIX.length));
      channel.onOpen(() => streamFile(channel, size));
      return;
    }
    lastSeenAt = Date.now();
    channel.onMessage((data) => {
      lastSeenAt = Date.now();
      handleMessage(channel, JSON.parse(data.toString()));
    });
  });

  peers.set(clientId, peer);
  return peer;
};

const connectSignaling = () => {
  const socket = new WebSocket(
    `${signalingUrl}/?role=daemon&daemon=${daemonId}`,
  );
  socket.onopen = () => console.log(`${daemonId} registered`);
  socket.onmessage = ({ data }) => {
    const { clientId, signal }: RoutedSignal = JSON.parse(data);
    const reply = (signal: Signal) => {
      const routed: RoutedSignal = { clientId, signal };
      if (socket.readyState === WebSocket.OPEN)
        socket.send(JSON.stringify(routed));
    };
    if (signal.type === 'description') {
      serveClient(clientId, reply).setRemoteDescription(signal.sdp, 'offer');
    } else {
      peers.get(clientId)?.addRemoteCandidate(signal.candidate, signal.mid);
    }
  };
  socket.onclose = () => setTimeout(connectSignaling, 1000);
};

connectSignaling();
