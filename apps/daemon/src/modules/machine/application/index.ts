import type { Provider } from '@nestjs/common';

import {
  KeepMachineOnlineUseCase,
  PairMachineUseCase,
} from './use-cases/index.js';

export const APPLICATION_PROVIDERS: Provider[] = [
  PairMachineUseCase,
  KeepMachineOnlineUseCase,
];
