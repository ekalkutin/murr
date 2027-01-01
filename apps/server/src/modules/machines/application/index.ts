import type { Provider } from '@nestjs/common';

import {
  ConnectMachineUseCase,
  CreatePairingCodeUseCase,
  ListMachinesUseCase,
  MarkMachineSeenUseCase,
  PairMachineUseCase,
  UnpairCurrentMachineUseCase,
  UnpairMachineUseCase,
} from './use-cases/index.js';

export const APPLICATION_PROVIDERS: Provider[] = [
  ConnectMachineUseCase,
  CreatePairingCodeUseCase,
  ListMachinesUseCase,
  MarkMachineSeenUseCase,
  PairMachineUseCase,
  UnpairCurrentMachineUseCase,
  UnpairMachineUseCase,
];
