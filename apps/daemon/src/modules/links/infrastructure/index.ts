import type { Provider } from '@nestjs/common';

import { murrHome } from '../../../shared/murr-home.js';
import { DevicesStore, PeerConnector } from '../application/ports/index.js';

import { DevicesStoreImpl } from './adapters/devices-store.impl.js';
import { PeerConnectorImpl } from './adapters/peer-connector.impl.js';
import { StunServers } from './webrtc/stun-servers.js';

export const INFRASTRUCTURE_PROVIDERS: Provider[] = [
  {
    provide: DevicesStore,
    useFactory: () => new DevicesStoreImpl(murrHome()),
  },
  {
    provide: PeerConnector,
    useFactory: () => new PeerConnectorImpl(new StunServers()),
  },
];
