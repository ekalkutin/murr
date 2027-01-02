import { randomUUID } from 'node:crypto';
import { lookup } from 'node:dns/promises';

import { PeerConnection, type DataChannel } from 'node-datachannel';

import {
  findRoute,
  isVpnAddress,
  resolveMdns,
  type HomeNetwork,
  type NetworkFacts,
  type NetworkWatch,
} from './network.ts';
import { parseReport } from './report.ts';
import {
  candidateFields,
  candidatesOf,
  CHUNK_BYTES,
  decodeAddress,
  describeCandidate,
  DOWNLOAD_BYTES,
  MESSAGE_LIMIT,
  withoutCandidates,
  type AttemptOffer,
  type AttemptResult,
  type ChannelCommand,
  type ChannelReply,
  type MachineReport,
  type Mode,
  type PathKind,
} from './shared.ts';

const GATHER_LIMIT_MS = 5000;
const SEND_BUFFER_BYTES = 1024 * 1024;
const MAX_ATTEMPTS = 20;
const ROUTE_INTERVAL_MS = 1000;

type Attempt = {
  result: AttemptResult & { machine: MachineReport };
  peer: PeerConnection;
  pageAddress: string;
  /** Answer of a phone that still has to change the network and tell its address. */
  waitingAnswer?: string;
  /** Compares the external address with the one from the start of the attempt. */
  checkExternal?: () => Promise<void>;
  routeTimer?: NodeJS.Timeout;
};

const isLoopback = (address: string) => /^(127\.|::1$)/.test(address);

const pathTo = async (
  address: string,
  type: string,
  home: HomeNetwork,
): Promise<PathKind> => {
  if (type === 'relay') return 'relay';
  if (isLoopback(address)) return 'loopback';
  const { source, egress } = await findRoute(address, home);
  if (source === address) return 'loopback';
  const isPrivate =
    /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|f[cde])/.test(
      address,
    );
  // A public address is another network even when the way to it starts in VPN.
  if (!isPrivate && !isVpnAddress(address)) return 'internet';
  return egress === 'vpn' ? 'vpn' : 'lan';
};

/**
 * In the mirrored mode of WSL a browser in Windows reaches WSL only through
 * 127.0.0.1, and the library never announces this address.
 */
const withLoopback = (sdp: string) => {
  const [candidate] = candidatesOf(sdp);
  if (!candidate) return sdp;
  const { port } = candidateFields(candidate);
  return `${sdp}a=candidate:99 1 UDP 2130706431 127.0.0.1 ${port} typ host\r\n`;
};

const serveChannel = (
  channel: DataChannel,
  onReport: (report: unknown) => AttemptResult,
) => {
  let received = 0;
  const reply = (message: ChannelReply) =>
    channel.isOpen() && channel.sendMessage(JSON.stringify(message));

  const streamDownload = () => {
    const chunk = Buffer.alloc(CHUNK_BYTES);
    let left = DOWNLOAD_BYTES;
    const pump = () => {
      while (
        left > 0 &&
        channel.isOpen() &&
        channel.bufferedAmount() < SEND_BUFFER_BYTES
      ) {
        channel.sendMessageBinary(chunk);
        left -= CHUNK_BYTES;
      }
    };
    channel.setBufferedAmountLowThreshold(SEND_BUFFER_BYTES / 4);
    channel.onBufferedAmountLow(pump);
    pump();
  };

  channel.onMessage((data) => {
    if (typeof data !== 'string') {
      received += data.byteLength;
      reply({ type: 'received', bytes: received });
      return;
    }
    if (data.length > MESSAGE_LIMIT) return;
    let command: ChannelCommand;
    try {
      command = JSON.parse(data);
    } catch {
      return;
    }
    if (command.type === 'ping')
      reply({ type: 'pong', sentAt: command.sentAt });
    if (command.type === 'download') streamDownload();
    if (command.type === 'report')
      reply({ type: 'result', result: onReport(command.report) });
  });
};

export const createMachine = (
  network: NetworkWatch,
  onChange: (result: AttemptResult) => void,
) => {
  const attempts = new Map<string, Attempt>();

  const find = (id: string) => {
    const attempt = attempts.get(id);
    if (!attempt) throw new Error('Проверка не найдена, начните её заново');
    return attempt;
  };

  /** The sockets of an attempt stop working when VPN takes or gives back the traffic. */
  const watchRoute = (attempt: Attempt, { source, external }: NetworkFacts) => {
    const { machine } = attempt.result;
    attempt.routeTimer = setInterval(async () => {
      const route = await network.currentRoute();
      if (route.source !== source) machine.isRouteChanged = true;
    }, ROUTE_INTERVAL_MS);
    // Another exit node changes only the external address.
    attempt.checkExternal = async () => {
      const now = (await network.inspect()).external;
      if (now && external && now !== external) machine.isRouteChanged = true;
    };
  };

  const finishWatching = async (attempt: Attempt) => {
    await attempt.checkExternal?.();
    clearInterval(attempt.routeTimer);
    if (attempt.result.page) onChange(attempt.result);
  };

  const drop = ({ peer, result, routeTimer }: Attempt) => {
    clearInterval(routeTimer);
    peer.close();
    attempts.delete(result.id);
  };

  const create = async (
    mode: Mode,
    isHinted: boolean,
    pageAddress: string,
    isFirst: boolean,
  ): Promise<AttemptOffer> => {
    const facts = await network.refresh();
    const { home, egress, stun } = facts;
    // libjuice uses a single STUN server and never tries the next one.
    const stunServer = stun.find(({ mapped }) => mapped)?.server;
    // The phone has started over, its previous codes are not needed any more.
    if (mode === 'mobile' && isFirst)
      for (const attempt of waiting())
        if (attempt.pageAddress === pageAddress) drop(attempt);
    if (attempts.size >= MAX_ATTEMPTS) {
      const [oldest] = attempts.values();
      drop(oldest!);
    }
    const id = randomUUID();
    const peer = new PeerConnection(id, {
      iceServers: stunServer ? [`stun:${stunServer}`] : [],
    });
    const result: Attempt['result'] = {
      id,
      startedAt: new Date().toISOString(),
      mode,
      isHinted,
      machine: {
        state: 'new',
        localCandidates: [],
        remoteCandidates: [],
        egress,
      },
    };
    const attempt: Attempt = { result, peer, pageAddress };
    attempts.set(id, attempt);
    if (mode === 'mobile') watchRoute(attempt, facts);

    peer.onLocalCandidate((candidate) => {
      result.machine.localCandidates.push(describeCandidate(candidate));
    });
    peer.onIceStateChange((state) => {
      // Closing is also reported, both after a failure and after the page is done.
      if (state === 'closed' || result.page) return;
      result.machine.state = state;
      if (state !== 'failed') return;
      onChange(result);
      void finishWatching(attempt);
    });

    const channel = peer.createDataChannel('probe');
    serveChannel(channel, (page) => report(id, page));
    channel.onOpen(async () => {
      const pair = peer.getSelectedCandidatePair();
      if (!pair) return;
      const { local, remote } = pair;
      result.machine.selectedPair = `${local.type} ${local.address}:${local.port} → ${remote.type} ${remote.address}:${remote.port}`;
      result.machine.path = await pathTo(remote.address, remote.type, home);
      onChange(result);
      void finishWatching(attempt);
    });

    await new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, GATHER_LIMIT_MS);
      peer.onGatheringStateChange((state) => {
        if (state !== 'complete') return;
        clearTimeout(timer);
        resolve();
      });
    });
    const { sdp } = peer.localDescription()!;
    return {
      id,
      startedAt: result.startedAt,
      sentAt: Date.now(),
      sdp: mode === 'computer' && isHinted ? withLoopback(sdp) : sdp,
    };
  };

  const accept = (attempt: Attempt, sdp: string, candidates: string[]) => {
    const { machine } = attempt.result;
    machine.remoteCandidates = candidates.map(describeCandidate);
    attempt.peer.setRemoteDescription(withoutCandidates(sdp), 'answer');
    for (const candidate of candidates)
      attempt.peer.addRemoteCandidate(candidate, '0');
  };

  const findHidden = async ({ result }: Attempt, candidate: string) => {
    const { address } = candidateFields(candidate);
    const lanAddress = network.latest().home.address;
    const [isResolvedBySystem, multicast] = await Promise.all([
      lookup(address).then(
        () => true,
        () => false,
      ),
      lanAddress ? resolveMdns(address, lanAddress) : undefined,
    ]);
    result.machine.hiddenAddress = {
      isResolvedBySystem,
      isResolvedByMulticast: !!multicast,
    };
    if (result.page) onChange(result);
  };

  const answer = (id: string, sdp: string) => {
    const attempt = find(id);
    const { mode, isHinted } = attempt.result;
    if (mode === 'mobile') {
      attempt.waitingAnswer = sdp;
      return;
    }

    const candidates = candidatesOf(sdp);
    const hidden = candidates.filter((candidate) =>
      candidateFields(candidate).address.endsWith('.local'),
    );
    if (isHinted && mode === 'wifi')
      candidates.push(
        ...hidden.map((candidate) =>
          candidate.replace(/\S+\.local/, attempt.pageAddress),
        ),
      );
    accept(attempt, sdp, candidates);

    // Takes seconds, the page does not wait for it.
    if (hidden[0]) void findHidden(attempt, hidden[0]);
  };

  const waiting = () =>
    [...attempts.values()].filter(({ waitingAnswer }) => waitingAnswer);

  const enterCode = (code: string) => {
    for (const attempt of waiting()) {
      const target = decodeAddress(code, attempt.result.id);
      if (!target) continue;
      accept(attempt, attempt.waitingAnswer!, [
        `candidate:1 1 UDP 1677729535 ${target.address} ${target.port} typ srflx raddr 0.0.0.0 rport 0`,
      ]);
      attempt.waitingAnswer = undefined;
      attempt.result.machine.codeEnteredAt = Date.now();
      void attempt.checkExternal?.();
      return true;
    }
    return false;
  };

  const report = (id: string, page: unknown) => {
    const { result } = find(id);
    result.page = parseReport(page);
    onChange(result);
    return result;
  };

  return {
    create,
    answer,
    enterCode,
    report,
    close: () => {
      for (const attempt of attempts.values()) drop(attempt);
    },
  };
};

export const warningsFor = (network: NetworkFacts) => {
  const warnings: string[] = [];
  if (network.egress === 'vpn')
    warnings.push(
      'Машина выходит в интернет через VPN. Мобильная проверка покажет связь именно с ним, домашняя сеть без VPN не проверяется. Не включайте, не выключайте и не переключайте его до конца проверки.',
    );
  if (!network.isHomeDirect)
    warnings.push(
      'Домашняя сеть машины тоже идёт через VPN, телефон может не открыть страницу.',
    );
  if (network.home.isAmbiguous)
    warnings.push(
      'У машины несколько сетей, неясно, какая домашняя. Перезапустите пробу и укажите адрес: --host <адрес>.',
    );
  if (!network.stun.some(({ mapped }) => mapped))
    warnings.push(
      'Ни один STUN-сервер не ответил, машина не знает своего внешнего адреса. Проверка с мобильного не сработает, укажите другой сервер: --stun host:port.',
    );
  if (network.mapping === 'port-per-server')
    warnings.push(
      'Роутер выдаёт для каждого адреса новый порт (симметричный NAT). Прямое соединение с мобильным маловероятно.',
    );
  if (!network.home.address)
    warnings.push('Локальная сеть не найдена, телефон не откроет страницу.');
  return warnings;
};
