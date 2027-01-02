import type { Provider } from '@nestjs/common';

import {
  OpenRuntimeSessionUseCase,
  WatchRuntimesUseCase,
} from './use-cases/index.js';

export const APPLICATION_PROVIDERS: Provider[] = [
  OpenRuntimeSessionUseCase,
  WatchRuntimesUseCase,
];
