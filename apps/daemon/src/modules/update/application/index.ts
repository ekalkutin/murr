import type { Provider } from '@nestjs/common';

import {
  KeepMurrUpdatedUseCase,
  UpdateMurrUseCase,
} from './use-cases/index.js';

export const APPLICATION_PROVIDERS: Provider[] = [
  KeepMurrUpdatedUseCase,
  UpdateMurrUseCase,
];
