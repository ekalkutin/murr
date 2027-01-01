import type { Provider } from '@nestjs/common';

import { SystemService } from '../application/ports/index.js';

import { SystemdService } from './adapters/systemd-service.impl.js';
import { UnsupportedService } from './adapters/unsupported-service.impl.js';

export const INFRASTRUCTURE_PROVIDERS: Provider[] = [
  {
    provide: SystemService,
    useClass:
      process.platform === 'linux' ? SystemdService : UnsupportedService,
  },
];
