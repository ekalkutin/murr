import type { Provider } from '@nestjs/common';

import { RuntimeStates } from '../domain/entities/index.js';

import { RuntimeSessions } from './sessions/index.js';
import {
  OpenRuntimeSessionUseCase,
  UpdateRuntimeUseCase,
  WaitForRuntimeUpdateUseCase,
  WatchRuntimesUseCase,
} from './use-cases/index.js';

export const APPLICATION_PROVIDERS: Provider[] = [
  { provide: RuntimeStates, useFactory: () => new RuntimeStates() },
  RuntimeSessions,
  OpenRuntimeSessionUseCase,
  UpdateRuntimeUseCase,
  WaitForRuntimeUpdateUseCase,
  WatchRuntimesUseCase,
];
