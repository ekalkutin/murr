import type { Provider } from '@nestjs/common';

import { murrHome } from '../../../shared/murr-home.js';
import {
  DevicesStore,
  PeerConnector,
  UdpPort,
} from '../application/ports/index.js';

import { DevicesStoreImpl } from './adapters/devices-store.impl.js';
import { PeerConnectorImpl } from './adapters/peer-connector.impl.js';
import { UdpPortImpl } from './adapters/udp-port.impl.js';
import { StunServers } from './webrtc/stun-servers.js';

export const INFRASTRUCTURE_PROVIDERS: Provider[] = [
  {
    provide: DevicesStore,
    useFactory: () => new DevicesStoreImpl(murrHome()),
  },
  {
    provide: PeerConnector,
    inject: [UdpPort],
    useFactory: (port: UdpPort) =>
      new PeerConnectorImpl(new StunServers(), port),
  },
  {
    provide: UdpPort,
    useFactory: () => new UdpPortImpl(murrHome()),
  },
];
