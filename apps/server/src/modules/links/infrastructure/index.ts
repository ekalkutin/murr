import type { Provider } from '@nestjs/common';

import { DeviceRepository } from '../application/ports/index.js';

import { DeviceRepositoryImpl } from './persistence/repositories/device-repository.impl.js';

export const INFRASTRUCTURE_PROVIDERS: Provider[] = [
  { provide: DeviceRepository, useClass: DeviceRepositoryImpl },
];
