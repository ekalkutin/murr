import { createSocket } from 'node:dgram';
import { once } from 'node:events';

import { afterEach, beforeEach, expect, it } from 'vitest';

import { PortMapping } from '@murr/contracts/daemon/links';

import { UdpPortBusy, type UdpPort } from '../../application/ports/index.js';
import type { StunServers } from '../webrtc/stun-servers.js';

import { PeerConnectorImpl } from './peer-connector.impl.js';
import { UdpPortImpl } from './udp-port.impl.js';

const stun = {
  find: async () => ({
    server: null,
    network: {
      hasExternalAddress: false,
      portMapping: PortMapping.Unknown,
      isPublic: false,
    },
  }),
} as unknown as StunServers;

const closing: { close: () => void }[] = [];
let port: number;
let connector: PeerConnectorImpl;

beforeEach(async () => {
  const socket = createSocket('udp4').bind(0);
  await once(socket, 'listening');
  port = socket.address().port;
  socket.close();
  await once(socket, 'close');
  const files = new UdpPortImpl('/nowhere');
  const udpPort: UdpPort = {
    get: () => port,
    set: () => {},
    isFree: (one) => files.isFree(one),
  };
  connector = new PeerConnectorImpl(stun, udpPort);
});
afterEach(() => {
  for (const one of closing.splice(0)) one.close();
});

/** Без адресов: до соединения дело не доходит. */
const OFFER = [
  'v=0',
  'o=rtc 1772920318 0 IN IP4 127.0.0.1',
  's=-',
  't=0 0',
  'a=group:BUNDLE 0',
  'a=msid-semantic:WMS *',
  'a=ice-options:ice2 trickle',
  'a=fingerprint:sha-256 22:67:EA:F6:1A:31:55:29:59:70:92:9D:D8:EF:84:8F:D5:DB:F5:2F:58:E1:0C:49:44:12:16:F8:E4:1C:97:5E',
  'm=application 48594 UDP/DTLS/SCTP webrtc-datachannel',
  'c=IN IP4 0.0.0.0',
  'a=mid:0',
  'a=sendrecv',
  'a=sctp-port:5000',
  'a=max-message-size:262144',
  'a=setup:actpass',
  'a=ice-ufrag:nJOv',
  'a=ice-pwd:0iSbxKeQu9vUqG2mAYbe/2',
  '',
].join('\r\n');

it('names the port that another program has taken', async () => {
  const other = createSocket('udp4').bind(port);
  closing.push(other);
  await once(other, 'listening');

  const error = await connector
    .connect(OFFER)
    .catch((reason: unknown) => reason);
  expect(error).toBeInstanceOf(UdpPortBusy);
  expect(error).toMatchObject({ port });
});

it('does not blame the port for a bad offer while it holds it itself', async () => {
  const peer = await connector.connect(OFFER);
  closing.push(peer);
  expect(peer.network.udpPort).toBe(port);

  const broken = OFFER.replace(/^a=ice-ufrag.*\r\n/m, '');
  const error = await connector
    .connect(broken)
    .catch((reason: unknown) => reason);
  expect(error).toBeInstanceOf(Error);
  expect(error).not.toBeInstanceOf(UdpPortBusy);
});
