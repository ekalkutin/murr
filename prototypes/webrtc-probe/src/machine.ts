import { randomUUID } from 'node:crypto';
import { lookup } from 'node:dns/promises';

import { PeerConnection, type DataChannel } from 'node-datachannel';

import {
  findLanAddress,
  isVpnAddress,
  resolveMdns,
  sourceAddressFor,
  type NetworkFacts,
} from './network.ts';
import {
  candidateFields,
  candidatesOf,
  CHUNK_BYTES,
  decodeAddress,
  describeCandidate,
  DOWNLOAD_BYTES,
  withoutCandidates,
  type AttemptOffer,
  type AttemptResult,
  type ChannelCommand,
  type ChannelReply,
  type Mode,
  type PageReport,
  type PathKind,
} from './shared.ts';

const GATHER_LIMIT_MS = 5000;
const SEND_BUFFER_BYTES = 1024 * 1024;
const MAX_ATTEMPTS = 20;

type Attempt = {
  result: AttemptResult;
  peer: PeerConnection;
  pageAddress: string;
  /** Answer of a phone that still has to change the network and tell its address. */
  waitingAnswer?: string;
};

const isLoopback = (address: string) => /^(127\.|::1$)/.test(address);

const pathTo = async (address: string, type: string): Promise<PathKind> => {
  if (type === 'relay') return 'relay';
  if (isLoopback(address)) return 'loopback';
  const source = await sourceAddressFor(address);
  if (isVpnAddress(address) || (source && isVpnAddress(source))) return 'vpn';
  if (source === address) return 'loopback';
  return /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|f[cde])/.test(
    address,
  )
    ? 'lan'
    : 'internet';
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
  onReport: (report: PageReport) => AttemptResult,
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
    const command: ChannelCommand = JSON.parse(data);
    if (command.type === 'ping')
      reply({ type: 'pong', sentAt: command.sentAt });
    if (command.type === 'download') streamDownload();
    if (command.type === 'report')
      reply({ type: 'result', result: onReport(command.report) });
  });
};

export const createMachine = (
  network: NetworkFacts,
  onChange: (result: AttemptResult) => void,
) => {
  const attempts = new Map<string, Attempt>();
  // libjuice uses a single STUN server and never tries the next one.
  const stunServer = network.stun.find(({ mapped }) => mapped)?.server;

  const find = (id: string) => {
    const attempt = attempts.get(id);
    if (!attempt) throw new Error('Проверка не найдена, начните её заново');
    return attempt;
  };

  const create = async (
    mode: Mode,
    isHinted: boolean,
    pageAddress: string,
  ): Promise<AttemptOffer> => {
    if (attempts.size >= MAX_ATTEMPTS) {
      const [oldest] = attempts.values();
      oldest!.peer.close();
      attempts.delete(oldest!.result.id);
    }
    const id = randomUUID();
    const peer = new PeerConnection(id, {
      iceServers: stunServer ? [`stun:${stunServer}`] : [],
    });
    const result: AttemptResult = {
      id,
      startedAt: new Date().toISOString(),
      mode,
      isHinted,
      machine: {
        state: 'new',
        localCandidates: [],
        remoteCandidates: [],
        isInternetViaVpn: network.isInternetViaVpn,
      },
    };
    attempts.set(id, { result, peer, pageAddress });

    peer.onLocalCandidate((candidate) => {
      result.machine.localCandidates.push(describeCandidate(candidate));
    });
    peer.onIceStateChange((state) => {
      // Closing is also reported, both after a failure and after the page is done.
      if (state === 'closed' || result.page) return;
      result.machine.state = state;
      if (state === 'failed') onChange(result);
    });

    const channel = peer.createDataChannel('probe');
    serveChannel(channel, (page) => report(id, page));
    channel.onOpen(async () => {
      const pair = peer.getSelectedCandidatePair();
      if (!pair) return;
      const { local, remote } = pair;
      result.machine.selectedPair = `${local.type} ${local.address}:${local.port} → ${remote.type} ${remote.address}:${remote.port}`;
      result.machine.path = await pathTo(remote.address, remote.type);
      onChange(result);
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
    const lanAddress = findLanAddress();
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
      return true;
    }
    return false;
  };

  const report = (id: string, page: PageReport) => {
    const { result } = find(id);
    result.page = page;
    onChange(result);
    return result;
  };

  return {
    create,
    answer,
    enterCode,
    report,
    isWaitingForCode: () => waiting().length > 0,
    close: () => {
      for (const { peer } of attempts.values()) peer.close();
    },
  };
};

export const warningsFor = (network: NetworkFacts) => {
  const warnings: string[] = [];
  if (network.isInternetViaVpn)
    warnings.push(
      'Интернет на этой машине идёт через VPN. Проверка с мобильного покажет путь через VPN, а не через домашний роутер. Отключите VPN и перезапустите пробу.',
    );
  if (!network.stun.some(({ mapped }) => mapped))
    warnings.push(
      'Ни один STUN-сервер не ответил, машина не знает своего внешнего адреса. Проверка с мобильного не сработает, укажите другой сервер: --stun host:port.',
    );
  if (network.mapping === 'port-per-server')
    warnings.push(
      'Роутер выдаёт для каждого адреса новый порт (симметричный NAT). Прямое соединение с мобильным маловероятно.',
    );
  if (!findLanAddress())
    warnings.push('Локальная сеть не найдена, телефон не откроет страницу.');
  return warnings;
};
