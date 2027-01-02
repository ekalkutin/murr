import {
  LINK_PROTOCOL_VERSION,
  LinkCloseReason,
  LinkLimits,
  LinkRefusal,
  STUN_SERVERS,
  type LinkAnswerDto,
} from '@murr/contracts/daemon/links';
import { LinksErrorCode } from '@murr/contracts/server/links';
import { MachinesErrorCode } from '@murr/contracts/server/machines';

import {
  canVerifyMachine,
  proveDevice,
  VerificationFailed,
  type MachineIdentity,
} from '../authentication.ts';
import { dtlsBinding, fingerprintOf } from '../dtls-binding.ts';
import { MessageStream } from '../message-stream.ts';

import { toPacketChannel } from './data-channel.ts';
import { inspectDevice } from './device-network.ts';
import type { DeviceKey, DeviceStore } from './device-store.ts';
import {
  explainNoPath,
  LinkFailed,
  LinkProblem,
  type PlainProblem,
} from './link-failure.ts';
import { ServerRefused, type LinkServer } from './link-server.ts';

const GATHERING_MS = 2_500;
/** Answers of other STUN servers show what kind of NAT it is. */
const MORE_ADDRESSES_MS = 300;
const CONNECTING_MS = 20_000;
/** ICE goes on looking for a path by itself, but the channel may be gone. */
const DISCONNECTED_LIMIT_MS = 3_000;

export type DialOptions = Readonly<{
  server: LinkServer;
  store: DeviceStore;
  accountId: string;
  /** As the server names it. The store remembers the key. */
  machine: MachineIdentity;
  stunServers?: readonly string[];
}>;

const PROBLEM_BY_CODE: Record<string, PlainProblem> = {
  [MachinesErrorCode.MachineOffline]: LinkProblem.MachineOffline,
  [MachinesErrorCode.MachineNotFound]: LinkProblem.MachineNotFound,
  [LinksErrorCode.MachineNotAnswering]: LinkProblem.MachineNotAnswering,
  [LinksErrorCode.TooManyOffers]: LinkProblem.TooManyLinks,
};

const toLinkFailed = (error: unknown): LinkFailed => {
  // Whatever the code is: the session may have expired or been ended.
  if (error instanceof ServerRefused && error.status === 401)
    return new LinkFailed(LinkProblem.SignedOut, error);
  const code = error instanceof ServerRefused ? error.code : null;
  const problem = PROBLEM_BY_CODE[code ?? ''] ?? LinkProblem.ServerUnreachable;
  return new LinkFailed(problem, error);
};

const isDeviceUnknown = (error: unknown): boolean =>
  error instanceof ServerRefused &&
  error.code === LinksErrorCode.DeviceNotFound;

/**
 * Opens one link: finds a path, checks the machine and proves this device. Only
 * then is the stream ready for chats. Throws `LinkFailed`.
 */
export const dialMachine = async (
  options: DialOptions,
  signal: AbortSignal,
): Promise<MessageStream> => {
  const { store, accountId, machine } = options;
  if (!isSupported()) throw new LinkFailed(LinkProblem.BrowserUnsupported);
  if (!(await canVerifyMachine()))
    throw new LinkFailed(LinkProblem.BrowserOutdated);
  if (!(await store.trustMachine(accountId, machine.id, machine.publicKey)))
    throw new LinkFailed(LinkProblem.MachineNotVerified);

  const connection = new RTCPeerConnection({
    iceServers: [
      {
        urls: (options.stunServers ?? STUN_SERVERS).map(
          (server) => `stun:${server}`,
        ),
      },
    ],
  });
  const stop = () => connection.close();
  signal.addEventListener('abort', stop, { once: true });
  try {
    return await connect(connection, options, signal);
  } catch (error) {
    stop();
    throw error;
  } finally {
    signal.removeEventListener('abort', stop);
  }
};

const isSupported = (): boolean =>
  'RTCPeerConnection' in globalThis &&
  'indexedDB' in globalThis &&
  // Missing on a page without HTTPS.
  !!globalThis.crypto?.subtle;

const connect = async (
  connection: RTCPeerConnection,
  options: DialOptions,
  signal: AbortSignal,
): Promise<MessageStream> => {
  const channel = connection.createDataChannel('murr');
  channel.binaryType = 'arraybuffer';
  const sdp = await gather(connection);
  signal.throwIfAborted();

  const sessionId = crypto.randomUUID();
  const { answer, device } = await exchange(options, sessionId, sdp);
  signal.throwIfAborted();
  if (answer.status === 'refused') throw toRefusal(answer);

  const channelBinding = dtlsBinding(
    fingerprintOf(sdp),
    fingerprintOf(answer.sdp),
  );
  const stream = openStream(connection, channel);
  try {
    await connection.setRemoteDescription({ type: 'answer', sdp: answer.sdp });
  } catch (error) {
    throw new LinkFailed(LinkProblem.ChannelLost, error);
  }

  if (!(await isOpened(connection, channel))) {
    signal.throwIfAborted();
    const isConnected = ['connected', 'completed'].includes(
      connection.iceConnectionState,
    );
    if (isConnected) throw new LinkFailed(LinkProblem.ChannelLost);
    // By now all STUN servers have answered, the offer had only the first ones.
    const network = await inspectDevice(
      connection.localDescription?.sdp ?? sdp,
      answer.sdp,
    );
    throw new LinkFailed({
      problem: LinkProblem.NoDirectPath,
      reason: explainNoPath(network, answer.network),
      machineUdpPort: answer.network.udpPort,
      isLocalNetworkDenied: network.isLocalNetworkDenied,
    });
  }

  await verify(stream, device, {
    sessionId,
    machine: options.machine,
    channelBinding,
  });
  signal.throwIfAborted();
  connection.oniceconnectionstatechange = () => {
    if (connection.iceConnectionState === 'disconnected')
      stream.checkAlive(DISCONNECTED_LIMIT_MS);
  };
  return stream;
};

/** Before the remote description, so that no packet can come too early. */
const openStream = (
  connection: RTCPeerConnection,
  channel: RTCDataChannel,
): MessageStream =>
  new MessageStream(toPacketChannel(connection, channel), {
    receiveBytes: LinkLimits.unverifiedBytes,
    unsentBytes: LinkLimits.unsentBytes,
  });

/** SDP with the addresses found in a reasonable time. */
const gather = async (connection: RTCPeerConnection): Promise<string> => {
  const { promise, resolve } = Promise.withResolvers<void>();
  const limit = setTimeout(resolve, GATHERING_MS);
  let hasExternal = false;
  connection.onicecandidate = ({ candidate }) => {
    if (!candidate) return resolve();
    if (candidate.type !== 'srflx' || hasExternal) return;
    hasExternal = true;
    setTimeout(resolve, MORE_ADDRESSES_MS);
  };
  await connection.setLocalDescription();
  await promise;
  clearTimeout(limit);
  return connection.localDescription!.sdp;
};

/** The server may not know a device, and then the machine may refuse it too. */
const INTRODUCTIONS = 2;

/** Introduces the device if the server or the machine does not know it. */
export const exchange = async (
  { server, store, accountId, machine }: DialOptions,
  sessionId: string,
  sdp: string,
): Promise<{ answer: LinkAnswerDto; device: DeviceKey }> => {
  /** `null` if the server does not know the device. */
  const ask = (device: DeviceKey): Promise<LinkAnswerDto | null> =>
    server
      .openLink(machine.id, {
        protocolVersion: LINK_PROTOCOL_VERSION,
        sessionId,
        deviceId: device.id,
        sdp,
      })
      .catch((error: unknown) => {
        if (isDeviceUnknown(error)) return null;
        throw error;
      });

  try {
    let device = await store.provide(accountId);
    let answer = await ask(device);
    for (let count = 0; count < INTRODUCTIONS; count++) {
      if (answer && !isStranger(answer)) break;
      device = await authorize(server, store, accountId, device);
      answer = await ask(device);
    }
    if (!answer) throw new LinkFailed(LinkProblem.DeviceRefused);
    return { answer, device };
  } catch (error) {
    throw error instanceof LinkFailed ? error : toLinkFailed(error);
  }
};

/**
 * A revoked device asks the server again too. The server has revoked it by now
 * and lets it have a new key only if its session is still good.
 */
const isStranger = (answer: LinkAnswerDto): boolean =>
  answer.status === 'refused' &&
  (answer.reason === LinkRefusal.DeviceUnknown ||
    answer.reason === LinkRefusal.DeviceRevoked);

const authorize = async (
  server: LinkServer,
  store: DeviceStore,
  accountId: string,
  device: DeviceKey,
): Promise<DeviceKey> => {
  try {
    await server.authorizeDevice(device.publicKey);
    return device;
  } catch (error) {
    const isRevoked =
      error instanceof ServerRefused &&
      error.code === LinksErrorCode.DeviceRevoked;
    if (!isRevoked) throw error;
  }
  await store.discard(accountId, device.id);
  const replacement = await store.provide(accountId);
  await server.authorizeDevice(replacement.publicKey);
  return replacement;
};

export const toRefusal = (
  answer: Extract<LinkAnswerDto, { status: 'refused' }>,
): LinkFailed => {
  switch (answer.reason) {
    case LinkRefusal.DeviceUnknown:
    case LinkRefusal.DeviceRevoked:
      return new LinkFailed(LinkProblem.DeviceRefused);
    case LinkRefusal.ProtocolUnsupported:
      return new LinkFailed(
        answer.protocolVersion < LINK_PROTOCOL_VERSION
          ? LinkProblem.MachineOutdated
          : LinkProblem.ClientOutdated,
      );
    case LinkRefusal.TooManyLinks:
      return new LinkFailed(LinkProblem.TooManyLinks);
    case LinkRefusal.UdpPortBusy:
      return new LinkFailed({
        problem: LinkProblem.MachineUdpPortBusy,
        machineUdpPort: answer.udpPort,
      });
    case LinkRefusal.Unavailable:
    case LinkRefusal.OfferInvalid:
      return new LinkFailed(LinkProblem.MachineUnable);
  }
};

const isOpened = (
  connection: RTCPeerConnection,
  channel: RTCDataChannel,
): Promise<boolean> => {
  const { promise, resolve } = Promise.withResolvers<boolean>();
  const limit = setTimeout(() => resolve(false), CONNECTING_MS);
  const check = () => {
    if (channel.readyState === 'open') resolve(true);
    if (['failed', 'closed'].includes(connection.iceConnectionState))
      resolve(false);
    if (channel.readyState === 'closed') resolve(false);
  };
  channel.addEventListener('open', check);
  channel.addEventListener('close', check);
  connection.addEventListener('iceconnectionstatechange', check);
  connection.addEventListener('signalingstatechange', check);
  check();
  return promise.finally(() => clearTimeout(limit));
};

const verify = async (
  stream: MessageStream,
  device: DeviceKey,
  channel: Parameters<typeof proveDevice>[2],
): Promise<void> => {
  const limit = setTimeout(
    () => stream.close(LinkCloseReason.Silent),
    LinkLimits.verificationMs,
  );
  try {
    await proveDevice(stream, device, channel);
    stream.allow({
      receiveBytes: LinkLimits.eventBytes,
      unsentBytes: LinkLimits.unsentBytes,
    });
  } catch (error) {
    const { closeReason } = stream;
    stream.close();
    if (error instanceof VerificationFailed)
      throw new LinkFailed(LinkProblem.MachineNotVerified, error);
    throw new LinkFailed(
      closeReason === LinkCloseReason.DeviceRefused
        ? LinkProblem.DeviceRefused
        : LinkProblem.ChannelLost,
      error,
    );
  } finally {
    clearTimeout(limit);
  }
};
