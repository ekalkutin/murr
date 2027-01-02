import type { Provider } from '@nestjs/common';

import {
  OpenRuntimeSessionUseCase,
  UpdateRuntimeUseCase,
  WatchRuntimesUseCase,
} from './use-cases/index.js';

export const APPLICATION_PROVIDERS: Provider[] = [
  OpenRuntimeSessionUseCase,
  UpdateRuntimeUseCase,
  WatchRuntimesUseCase,
];
