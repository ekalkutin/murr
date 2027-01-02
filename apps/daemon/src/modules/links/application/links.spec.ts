import { generateKeyPairSync, sign } from 'node:crypto';

import { Logger } from '@nestjs/common';
import { Subject, type Observable } from 'rxjs';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import type { ChatEventDto } from '@murr/contracts/daemon/chats';
import {
  LINK_PROTOCOL_VERSION,
  LinkCloseReason,
  LinkLimits,
  LinkRefusal,
  PortMapping,
} from '@murr/contracts/daemon/links';
import { MessageStream, proveDevice } from '@murr/link';
import {
  createChannelPair,
  createDevice,
  type ChannelPair,
} from '@murr/link/testing';

import type { Chats } from '../../chats/index.js';

import { AllowedDevices } from './allowed-devices.js';
import { CrashGuard } from './crash-guard.js';
import { Links } from './links.js';
import {
  UdpPortBusy,
  type CrashesStore,
  type DevicesStore,
  type LinkCrashes,
  type Peer,
  type PeerConnector,
} from './ports/index.js';

const LIMITS = { receiveBytes: 1_000_000, unsentBytes: 10_000_000 };
const BINDING = 'dtls one two';

const keys = generateKeyPairSync('ed25519');
const machine = {
  id: crypto.randomUUID(),
  publicKey: keys.publicKey
    .export({ format: 'der', type: 'spki' })
    .toString('base64'),
  sign: (text: string) =>
    sign(null, Buffer.from(text), keys.privateKey).toString('base64'),
};
const store = {
  load: vi.fn<DevicesStore['load']>(),
  save: vi.fn<DevicesStore['save']>(),
  forgetKeys: vi.fn<DevicesStore['forgetKeys']>(),
  delete: vi.fn<DevicesStore['delete']>(),
};
const connector = {
  load: vi.fn<PeerConnector['load']>(),
  connect: vi.fn<PeerConnector['connect']>(),
};
const crashes = {
  load: vi.fn<CrashesStore['load']>(),
  save: vi.fn<CrashesStore['save']>(),
};
const chats = {
  connect: vi.fn<(commands: Observable<unknown>) => Observable<ChatEventDto>>(),
};

let devices: AllowedDevices;
let links: Links;
let phone: Awaited<ReturnType<typeof createDevice>>;
let pairs: ChannelPair[];
let peers: (Peer & { close: ReturnType<typeof vi.fn<() => void>> })[];
const streams: MessageStream[] = [];

const createLinks = () =>
  new Links(
    devices,
    connector,
    new CrashGuard(crashes),
    chats as unknown as Chats,
  );

const allow = (...allowed: { publicKey: string }[]) =>
  devices.update(machine.id, {
    publicKeys: allowed.map(({ publicKey }) => publicKey),
    revokedDeviceIds: [],
  });

beforeEach(async () => {
  Logger.overrideLogger(false);
  vi.resetAllMocks();
  store.load.mockReturnValue(null);
  crashes.load.mockReturnValue(null);
  pairs = [];
  peers = [];
  connector.connect.mockImplementation(async () => {
    const pair = createChannelPair();
    pairs.push(pair);
    const peer = {
      answerSdp: 'answer',
      network: {
        hasExternalAddress: true,
        portMapping: PortMapping.Stable,
        isPublic: false,
        udpPort: null,
      },
      opened: Promise.resolve({
        channel: pair.machine,
        channelBinding: BINDING,
        path: 'over the internet',
      }),
      close: vi.fn<() => void>(),
    };
    peers.push(peer);
    return peer;
  });
  chats.connect.mockImplementation(() => new Subject());
  phone = await createDevice();
  devices = new AllowedDevices(store);
  links = createLinks();
  links.open(machine);
  await devices.open(machine.id);
  await allow(phone);
});

afterEach(() => {
  vi.useRealTimers();
  links.close();
  for (const stream of streams.splice(0)) stream.close();
});

const offerOf = (deviceId = phone.id) => ({
  protocolVersion: LINK_PROTOCOL_VERSION,
  sessionId: crypto.randomUUID(),
  deviceId,
  sdp: 'offer',
});

const openDevice = async (device = phone) => {
  const offer = offerOf(device.id);
  const answer = await links.answer(offer);
  if (answer.status === 'refused') throw new Error(answer.reason);
  const stream = new MessageStream(pairs.at(-1)!.device, LIMITS);
  streams.push(stream);
  return { stream, sessionId: offer.sessionId };
};
const connect = async (device = phone) => {
  const { stream, sessionId } = await openDevice(device);
  await proveDevice(stream, device, {
    sessionId,
    machine,
    channelBinding: BINDING,
  });
  await vi.waitFor(() => expect(chats.connect).toHaveBeenCalled());
  return stream;
};

it('gives chats to a verified device', async () => {
  const events = new Subject<ChatEventDto>();
  const onCommand = vi.fn<(command: unknown) => void>();
  chats.connect.mockImplementation((commands) => {
    commands.subscribe(onCommand);
    return events;
  });
  const stream = await connect();
  stream.send({ id: 1 });
  await vi.waitFor(() => expect(onCommand).toHaveBeenCalledWith({ id: 1 }));

  const event: ChatEventDto = {
    event: 'command-accepted',
    data: { commandId: crypto.randomUUID() },
  };
  events.next(event);
  expect(await stream.next()).toEqual(event);
});

it('does not touch chats before the device is verified', async () => {
  const { stream } = await openDevice();
  await stream.next();
  stream.send({ id: crypto.randomUUID(), command: 'subscribe', data: {} });

  await expect(stream.next()).rejects.toThrow(LinkCloseReason.DeviceRefused);
  expect(chats.connect).not.toHaveBeenCalled();
});

it('does not let one device in on the offer of another', async () => {
  const laptop = await createDevice();
  await allow(phone, laptop);
  const { stream, sessionId } = await openDevice(phone);

  await expect(
    proveDevice(stream, laptop, {
      sessionId,
      machine,
      channelBinding: BINDING,
    }),
  ).rejects.toThrow('closed');
  expect(chats.connect).not.toHaveBeenCalled();
});

it('keeps a verified link for longer than the proof may take', async () => {
  vi.useFakeTimers();
  const stream = await connect();
  await vi.advanceTimersByTimeAsync(LinkLimits.verificationMs * 3);
  expect(stream.closeReason).toBeNull();
});

it('does not wait for a proof forever', async () => {
  vi.useFakeTimers();
  const { stream } = await openDevice();
  await vi.advanceTimersByTimeAsync(LinkLimits.verificationMs + 10);
  expect(stream.closeReason).not.toBeNull();
});

it.each([
  [
    'an unknown device',
    () => offerOf('x'.repeat(43)),
    LinkRefusal.DeviceUnknown,
  ],
  [
    'another protocol',
    () => ({ ...offerOf(), protocolVersion: LINK_PROTOCOL_VERSION + 1 }),
    LinkRefusal.ProtocolUnsupported,
  ],
])('refuses %s without opening a connection', async (_, offer, reason) => {
  expect(await links.answer(offer())).toMatchObject({
    status: 'refused',
    reason,
  });
  expect(connector.connect).not.toHaveBeenCalled();
});

it('tells when WebRTC is broken or the offer is', async () => {
  connector.load.mockImplementationOnce(() => {
    throw new Error('GLIBC_2.38 not found');
  });
  expect(await links.answer(offerOf())).toMatchObject({
    reason: LinkRefusal.Unavailable,
  });
  connector.connect.mockRejectedValueOnce(new Error('bad SDP'));
  expect(await links.answer(offerOf())).toMatchObject({
    reason: LinkRefusal.OfferInvalid,
  });
});

it('tells a revoked device from an unknown one', async () => {
  await devices.update(machine.id, {
    publicKeys: [],
    revokedDeviceIds: [phone.id],
  });
  // Сервер восстановили из копии, где устройство ещё не отозвано.
  await allow(phone);

  expect(await links.answer(offerOf())).toMatchObject({
    reason: LinkRefusal.DeviceRevoked,
  });
  expect(connector.connect).not.toHaveBeenCalled();
});

it('names the UDP port that is busy', async () => {
  connector.connect.mockRejectedValueOnce(new UdpPortBusy(41_000));
  expect(await links.answer(offerOf())).toEqual({
    status: 'refused',
    reason: LinkRefusal.UdpPortBusy,
    udpPort: 41_000,
    protocolVersion: LINK_PROTOCOL_VERSION,
  });
});

it('marks an open link before it touches the library', async () => {
  connector.load.mockImplementation(() => {
    expect(crashes.save.mock.lastCall![0].hasOpenLink).toBe(true);
  });
  await connect();
  expect(connector.load).toHaveBeenCalled();

  links.close();
  expect(crashes.save.mock.lastCall![0].hasOpenLink).toBe(false);
});

it('opens no links for a while after repeated crashes', async () => {
  const now = Date.now();
  let saved: LinkCrashes = { hasOpenLink: true, crashedAt: [now - 2, now - 1] };
  crashes.load.mockImplementation(() => saved);
  crashes.save.mockImplementation((next) => {
    saved = next;
  });
  links = createLinks();
  links.open(machine);

  expect(await links.answer(offerOf())).toMatchObject({
    reason: LinkRefusal.Unavailable,
  });
  expect(connector.load).not.toHaveBeenCalled();
});

it('closes the links of a revoked device at once and keeps the others', async () => {
  const laptop = await createDevice();
  await allow(phone, laptop);
  const ofPhone = await connect(phone);
  const ofLaptop = await connect(laptop);
  await allow(laptop);

  await vi.waitFor(() =>
    expect(ofPhone.closeReason).toBe(LinkCloseReason.DeviceRefused),
  );
  expect(ofLaptop.closeReason).toBeNull();
});

it('does not answer a device that was revoked meanwhile', async () => {
  const connected = Promise.withResolvers<void>();
  const connectPeer = connector.connect.getMockImplementation()!;
  connector.connect.mockImplementationOnce(async (sdp) => {
    await connected.promise;
    return connectPeer(sdp);
  });
  const answer = links.answer(offerOf());
  await vi.waitFor(() => expect(connector.connect).toHaveBeenCalled());
  await allow();
  connected.resolve();

  expect(await answer).toMatchObject({ reason: LinkRefusal.DeviceUnknown });
  expect(peers[0]!.close).toHaveBeenCalled();
});

it('limits live links of one device', async () => {
  for (let index = 0; index < LinkLimits.linksPerDevice; index++)
    await connect();

  expect(await links.answer(offerOf())).toMatchObject({
    reason: LinkRefusal.TooManyLinks,
  });
});

it('gives the place of an abandoned tab to a new one', async () => {
  for (let index = 0; index < LinkLimits.linksPerDevice; index++)
    await connect();
  pairs[3]!.goSilent();
  const now = performance.now();
  // Остальные ответили только что.
  const clock = vi.spyOn(performance, 'now').mockReturnValue(now + 7_000);
  for (const [index, pair] of pairs.entries())
    if (index !== 3) pair.device.send(new Uint8Array([3]));
  await new Promise((resolve) => setTimeout(resolve, 10));

  expect(await links.answer(offerOf())).toMatchObject({ status: 'accepted' });
  expect(streams.filter(({ closeReason }) => closeReason)).toEqual([]);
  clock.mockRestore();
});

it('limits offers of one device', async () => {
  const refusals: unknown[] = [];
  for (let index = 0; index < 40; index++) {
    connector.connect.mockRejectedValueOnce(new Error('bad SDP'));
    const answer = await links.answer(offerOf());
    if (answer.status === 'refused') refusals.push(answer.reason);
  }
  expect(refusals.slice(0, 30)).toEqual(
    Array.from({ length: 30 }, () => LinkRefusal.OfferInvalid),
  );
  expect(refusals.at(-1)).toBe(LinkRefusal.TooManyLinks);
});

it('cuts off a device that floods it with commands', async () => {
  const stream = await connect();
  for (let index = 0; index < LinkLimits.commandsAtOnce + 50; index++)
    stream.send(index);

  await vi.waitFor(() =>
    expect(stream.closeReason).toBe(LinkCloseReason.ProtocolViolated),
  );
});

it('says that chats do not work', async () => {
  chats.connect.mockImplementation(() => {
    throw new Error('The database is damaged');
  });
  const stream = await connect();
  await vi.waitFor(() =>
    expect(stream.closeReason).toBe(LinkCloseReason.ChatsUnavailable),
  );
});

it('stops listening to chats once the device has gone', async () => {
  const events = new Subject<ChatEventDto>();
  const onEnd = vi.fn<() => void>();
  chats.connect.mockImplementation((commands) => {
    commands.subscribe({ complete: onEnd });
    return events;
  });
  const stream = await connect();
  stream.close();
  await vi.waitFor(() => expect(onEnd).toHaveBeenCalledOnce());
});

it('closes everything with the machine', async () => {
  const stream = await connect();
  links.close();
  await vi.waitFor(() => expect(stream.closeReason).not.toBeNull());
  expect(await links.answer(offerOf())).toMatchObject({
    reason: LinkRefusal.DeviceUnknown,
  });
});
