import type { Provider } from '@nestjs/common';

import { murrHome } from '../../../shared/murr-home.js';
import {
  DaemonLock,
  PairingApi,
  PairingStore,
  ServerConnection,
} from '../application/ports/index.js';

import { DaemonLockImpl } from './adapters/daemon-lock.impl.js';
import { PairingApiImpl } from './adapters/pairing-api.impl.js';
import { PairingStoreImpl } from './adapters/pairing-store.impl.js';
import { ServerConnectionImpl } from './connection/server-connection.impl.js';

export const INFRASTRUCTURE_PROVIDERS: Provider[] = [
  {
    provide: PairingStore,
    useFactory: () => new PairingStoreImpl(murrHome()),
  },
  {
    provide: DaemonLock,
    useFactory: () => new DaemonLockImpl(murrHome()),
  },
  { provide: PairingApi, useClass: PairingApiImpl },
  { provide: ServerConnection, useClass: ServerConnectionImpl },
];
