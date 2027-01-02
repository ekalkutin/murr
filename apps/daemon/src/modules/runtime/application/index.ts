import type { Provider } from '@nestjs/common';

import { OpenSessionUseCase, WatchRuntimesUseCase } from './use-cases/index.js';

export const APPLICATION_PROVIDERS: Provider[] = [
  OpenSessionUseCase,
  WatchRuntimesUseCase,
];
