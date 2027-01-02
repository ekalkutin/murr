import type { Provider } from '@nestjs/common';

import {
  AuthorizeDeviceUseCase,
  OpenLinkUseCase,
  RevokeDeviceUseCase,
  SyncMachineDevicesUseCase,
} from './use-cases/index.js';

export const APPLICATION_PROVIDERS: Provider[] = [
  AuthorizeDeviceUseCase,
  OpenLinkUseCase,
  RevokeDeviceUseCase,
  SyncMachineDevicesUseCase,
];
