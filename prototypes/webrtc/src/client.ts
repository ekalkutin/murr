import type {
  ClientMessage,
  DaemonMessage,
  JournalEvent,
  Signal,
} from './protocol.ts';

const params = new URLSearchParams(location.search);
const signalingUrl = params.get('signaling') ?? `ws://${location.host}`;
const daemonId = params.get('daemon') ?? 'dev';

const PING_INTERVAL_MS = 500;
const SILENCE_LIMIT_MS = 2500;
const CONNECT_LIMIT_MS = 5000;

type Command = Extract<ClientMessage, { type: 'send' }>;

const connectTimes: number[] = [];
const roundTrips: number[] = [];
const events: JournalEvent[] = [];
const unsent = new Map<string, Command>();
let peer: RTCPeerConnection | undefined;
let chat: RTCDataChannel | undefined;
let lastHeardAt = 0;
let deltas = 0;
let daemonMemoryMb = 0;
let status = 'connecting';

const element = (id: string) => document.getElementById(id)!;

const showStatus = (text: string) => {
  status = text;
  element('status').textContent = text;
};

const sendToDaemon = (message: ClientMessage) => {
  if (chat?.readyState === 'open') chat.send(JSON.stringify(message));
};

const sendCommand = (text: string, replies = 5) => {
  const command: Command = {
    type: 'send',
    commandId: Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-'),
    text,
    replies,
  };
  unsent.set(command.commandId, command);
  sendToDaemon(command);
};

const receive = (message: DaemonMessage) => {
  lastHeardAt = performance.now();
  switch (message.type) {
    case 'event': {
      const { event } = message;
      events.push(event);
      if (event.commandId) unsent.delete(event.commandId);
      element('stream').textContent = '';
      element('log').append(`${event.seq}. ${event.author}: ${event.text}\n`);
      return;
    }
    case 'delta':
      deltas++;
      element('stream').append(message.text);
      return;
    case 'pong':
      roundTrips.push(performance.now() - message.sentAt);
      daemonMemoryMb = message.daemonMemoryMb;
  }
};

const selectedPair = async () => {
  const reports = [...((await peer?.getStats()) ?? new Map()).values()];
  const pair = reports.find(
    ({ type, state, nominated }) =>
      type === 'candidate-pair' && state === 'succeeded' && nominated,
  );
  const describe = (id: string) => {
    const candidate = reports.find((report) => report.id === id);
    return `${candidate?.address}:${candidate?.port} ${candidate?.candidateType}`;
  };
  return pair
    ? `${describe(pair.localCandidateId)} → ${describe(pair.remoteCandidateId)}`
    : 'нет';
};

const openChannel = (label: string) => {
  const connection = new RTCPeerConnection();
  const channel = connection.createDataChannel(label);
  const signaling = new WebSocket(
    `${signalingUrl}/?role=client&daemon=${daemonId}`,
  );

  const pendingSignals: Signal[] = [];
  const signal = (message: Signal) => {
    if (signaling.readyState === WebSocket.OPEN)
      signaling.send(JSON.stringify(message));
    else pendingSignals.push(message);
  };
  signaling.onopen = () => pendingSignals.splice(0).forEach(signal);
  signaling.onmessage = async ({ data }) => {
    const message: Signal = JSON.parse(data);
    if (message.type === 'description')
      await connection.setRemoteDescription({
        type: message.sdpType,
        sdp: message.sdp,
      });
    else
      await connection.addIceCandidate({
        candidate: message.candidate.replace(/^a=/, ''),
        sdpMid: message.mid,
      });
  };

  connection.onicecandidate = ({ candidate }) => {
    if (candidate?.candidate)
      signal({
        type: 'candidate',
        candidate: candidate.candidate,
        mid: candidate.sdpMid ?? '0',
      });
  };
  void connection.setLocalDescription().then(() => {
    const { sdp } = connection.localDescription!;
    signal({ type: 'description', sdpType: 'offer', sdp });
  });

  channel.addEventListener('open', () => signaling.close());
  const close = () => {
    signaling.close();
    connection.close();
  };
  return { connection, channel, close };
};

// Every loss of the channel makes a new connection, the journal restores the rest.
const connect = () => {
  const startedAt = performance.now();
  const { connection, channel, close } = openChannel('chat');
  peer = connection;
  chat = channel;
  showStatus('connecting');

  channel.onopen = () => {
    lastHeardAt = performance.now();
    connectTimes.push(performance.now() - startedAt);
    sendToDaemon({ type: 'hello', lastSeq: events.at(-1)?.seq ?? 0 });
    unsent.forEach(sendToDaemon);
    showStatus('connected');
    void selectedPair().then((pair) => (element('pair').textContent = pair));
  };
  channel.onmessage = ({ data }) => receive(JSON.parse(data));

  const watchdog = setInterval(() => {
    const silent =
      channel.readyState === 'open'
        ? performance.now() - lastHeardAt > SILENCE_LIMIT_MS
        : performance.now() - startedAt > CONNECT_LIMIT_MS;
    if (!silent && channel.readyState !== 'closed') {
      sendToDaemon({ type: 'ping', sentAt: performance.now() });
      return;
    }
    clearInterval(watchdog);
    close();
    connect();
  }, PING_INTERVAL_MS);
};

const download = (size: number, { ownConnection = true } = {}) =>
  new Promise<{ seconds: number; inOrder: boolean }>((resolve, reject) => {
    const label = `file:${size}`;
    const own = ownConnection ? openChannel(label) : undefined;
    const channel = own?.channel ?? peer!.createDataChannel(label);
    channel.binaryType = 'arraybuffer';
    const startedAt = performance.now();
    let received = 0;
    let chunks = 0;
    let inOrder = true;
    channel.onclose = () => reject(new Error(`closed at ${received} bytes`));
    channel.onmessage = ({ data }: MessageEvent<ArrayBuffer>) => {
      inOrder &&= new DataView(data).getUint32(0) === chunks++;
      received += data.byteLength;
      if (received < size) return;
      channel.onclose = null;
      channel.close();
      own?.close();
      resolve({ seconds: (performance.now() - startedAt) / 1000, inOrder });
    };
  });

const murr = {
  sendCommand,
  download,
  selectedPair,
  state: () => ({
    status,
    connectTimes,
    roundTrips,
    deltas,
    daemonMemoryMb,
    unsent: unsent.size,
    seqs: events.map(({ seq }) => seq),
    commands: events.flatMap(({ commandId }) => commandId ?? []),
  }),
};
export type Murr = typeof murr;
Object.assign(window, { murr });

element('send').onclick = () => sendCommand('Привет');
element('file').onclick = async () => {
  element('file-result').textContent = 'идёт…';
  const { seconds, inOrder } = await download(100 * 2 ** 20);
  element('file-result').textContent =
    `${(100 / seconds).toFixed(0)} МиБ/с, порядок ${inOrder ? 'верный' : 'нарушен'}`;
};

connect();
