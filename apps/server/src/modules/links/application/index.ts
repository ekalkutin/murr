import type { Provider } from '@nestjs/common';

import {
  AuthorizeDeviceUseCase,
  OpenLinkUseCase,
  RevokeDeviceUseCase,
  RevokeSessionDevicesUseCase,
  SyncMachineDevicesUseCase,
  UseDeviceUseCase,
} from './use-cases/index.js';

export const APPLICATION_PROVIDERS: Provider[] = [
  AuthorizeDeviceUseCase,
  OpenLinkUseCase,
  RevokeDeviceUseCase,
  RevokeSessionDevicesUseCase,
  SyncMachineDevicesUseCase,
  UseDeviceUseCase,
];
