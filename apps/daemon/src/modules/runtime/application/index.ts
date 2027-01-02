import type { Provider } from '@nestjs/common';

import { WatchRuntimesUseCase } from './use-cases/index.js';

export const APPLICATION_PROVIDERS: Provider[] = [WatchRuntimesUseCase];
