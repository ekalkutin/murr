import type { Provider } from '@nestjs/common';

import {
  EnsureMachinePairedUseCase,
  KeepMachineOnlineUseCase,
  PairMachineUseCase,
} from './use-cases/index.js';

export const APPLICATION_PROVIDERS: Provider[] = [
  EnsureMachinePairedUseCase,
  KeepMachineOnlineUseCase,
  PairMachineUseCase,
];
