import type { Provider } from '@nestjs/common';

import {
  InstallServiceUseCase,
  UninstallServiceUseCase,
} from './use-cases/index.js';

export const APPLICATION_PROVIDERS: Provider[] = [
  InstallServiceUseCase,
  UninstallServiceUseCase,
];
