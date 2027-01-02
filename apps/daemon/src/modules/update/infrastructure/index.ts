import type { Provider } from '@nestjs/common';

import { DEFAULT_SERVER_URL } from '@murr/contracts/server/address';

import {
  BackgroundUpdate,
  Installer,
  ReleaseSource,
} from '../application/ports/index.js';

import { InstallerImpl } from './adapters/installer.impl.js';
import { ReleaseSourceImpl } from './adapters/release-source.impl.js';
import { SystemdUpdate } from './adapters/systemd-update.impl.js';

export const INFRASTRUCTURE_PROVIDERS: Provider[] = [
  {
    provide: ReleaseSource,
    useFactory: () => new ReleaseSourceImpl(`${DEFAULT_SERVER_URL}/install.sh`),
  },
  { provide: Installer, useClass: InstallerImpl },
  { provide: BackgroundUpdate, useClass: SystemdUpdate },
];
