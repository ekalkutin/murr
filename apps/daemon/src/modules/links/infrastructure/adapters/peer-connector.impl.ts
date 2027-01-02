import { setTimeout as wait } from 'node:timers/promises';

import type { OnModuleDestroy } from '@nestjs/common';
import type { PeerConnection } from 'node-datachannel';

import { LinkLimits } from '@murr/contracts/daemon/links';
import { dtlsBinding, fingerprintOf, normalizeFingerprint } from '@murr/link';

import {
  PeerConnector,
  type Peer,
  type UdpPort,
} from '../../application/ports/index.js';
import { describePath } from '../webrtc/addresses.js';
import {
  isHidden,
  parseCandidates,
  withAddress,
  withLoopback,
  withoutCandidates,
  type Candidate,
} from '../webrtc/candidates.js';
import { isWsl } from '../webrtc/is-wsl.js';
import { resolveMdns } from '../webrtc/mdns.js';
import { loadWebRtc, unloadWebRtc } from '../webrtc/native-library.js';
import { CLOSING_MS, toPacketChannel } from '../webrtc/packet-channel.js';
import type { StunServers } from '../webrtc/stun-servers.js';

const GATHERING_MS = 2_000;
/**
 * За выходным узлом VPN пакет устройства, пришедший раньше нашего, занимает порт
 * в NAT, и связи не будет. Поэтому устройство узнаёт наши адреса позже, чем к
 * нему ушли первые пакеты.
 */
const HEAD_START_MS = 300;
const CONNECTING_MS = 30_000;

type Opened = Awaited<Peer['opened']>;

export class PeerConnectorImpl
  extends PeerConnector
  implements OnModuleDestroy
{
  private isUsed = false;

  constructor(
    private readonly stunServers: StunServers,
    private readonly udpPort: UdpPort,
  ) {
    super();
  }

  /** Каналы к этому времени закрыты, осталось дать уйти последним пакетам. */
  public async onModuleDestroy(): Promise<void> {
    if (!this.isUsed) return;
    await wait(CLOSING_MS);
    unloadWebRtc();
  }

  public override load(): void {
    loadWebRtc();
  }

  public override async connect(offerSdp: string): Promise<Peer> {
    const { PeerConnection } = loadWebRtc();
    this.isUsed = true;
    fingerprintOf(offerSdp);
    const { server, network } = await this.stunServers.find();

    const port = this.udpPort.get();
    const peer = new PeerConnection('murr', {
      iceServers: server ? [`stun:${server}`] : [],
      ...(port && {
        portRangeBegin: port,
        portRangeEnd: port,
        // Одного порта хватает всем устройствам.
        enableIceUdpMux: true,
      }),
    });
    try {
      const opened = waitForChannel(peer);
      // Ошибку увидит тот, кто ждёт канал, а до него она не должна уронить daemon.
      opened.catch(() => {});
      const gathered = waitForAddresses(peer);
      peer.setRemoteDescription(withoutCandidates(offerSdp), 'offer');
      addCandidates(peer, parseCandidates(offerSdp));
      await Promise.all([gathered, wait(HEAD_START_MS)]);

      const sdp = peer.localDescription()?.sdp;
      if (!sdp) throw new Error('There is no answer to this offer');
      const answerSdp = isWsl() ? withLoopback(sdp) : sdp;
      if (answerSdp.length > LinkLimits.sdpLength)
        throw new Error('The answer is too long');
      return {
        answerSdp,
        network: { ...network, udpPort: port },
        opened,
        close: () => peer.close(),
      };
    } catch (error) {
      peer.close();
      throw error;
    }
  }
}

const waitForAddresses = (peer: PeerConnection): Promise<unknown> => {
  const { promise, resolve } = Promise.withResolvers<void>();
  peer.onGatheringStateChange((state) => {
    if (state === 'complete') resolve();
  });
  return Promise.race([promise, wait(GATHERING_MS)]);
};

const addCandidates = (
  peer: PeerConnection,
  candidates: readonly Candidate[],
): void => {
  const add = (line: string) => {
    try {
      peer.addRemoteCandidate(line, '0');
    } catch {
      // Соединение уже закрыли, или адрес библиотеке не подошёл.
    }
  };
  for (const candidate of candidates)
    if (!isHidden(candidate)) add(candidate.line);
    // Ищем секунды, поэтому ответ устройству этого не ждёт.
    else
      void resolveMdns(candidate.address).then((address) => {
        if (address) add(withAddress(candidate, address));
      });
};

const waitForChannel = (peer: PeerConnection): Promise<Opened> => {
  const { promise, resolve, reject } = Promise.withResolvers<Opened>();
  const limit = setTimeout(
    () => reject(new Error('no direct path was found')),
    CONNECTING_MS,
  );
  let closeChannel: (() => void) | null = null;

  peer.onStateChange((state) => {
    if (state !== 'failed' && state !== 'closed') return;
    reject(new Error('no direct path was found'));
    closeChannel?.();
  });
  peer.onDataChannel((dataChannel) => {
    // Один канал на связь, остальные никто не слушает.
    if (closeChannel) return dataChannel.close();
    const channel = toPacketChannel(peer, dataChannel);
    closeChannel = channel.closed;
    try {
      const { algorithm, value } = peer.remoteFingerprint();
      resolve({
        channel,
        channelBinding: dtlsBinding(
          normalizeFingerprint(algorithm, value),
          fingerprintOf(peer.localDescription()!.sdp),
        ),
        path: describePath(
          peer.getSelectedCandidatePair()?.remote.address ?? '',
        ),
      });
    } catch (error) {
      reject(error);
    }
  });
  return promise
    .catch((error: unknown) => {
      peer.close();
      throw error;
    })
    .finally(() => clearTimeout(limit));
};
