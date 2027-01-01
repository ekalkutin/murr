import type { Provider } from '@nestjs/common';

import {
  AuthenticateMachineUseCase,
  CreatePairingCodeUseCase,
  ListMachinesUseCase,
  MarkMachineSeenUseCase,
  PairMachineUseCase,
  UnpairCurrentMachineUseCase,
  UnpairMachineUseCase,
} from './use-cases/index.js';

export const APPLICATION_PROVIDERS: Provider[] = [
  AuthenticateMachineUseCase,
  CreatePairingCodeUseCase,
  ListMachinesUseCase,
  MarkMachineSeenUseCase,
  PairMachineUseCase,
  UnpairCurrentMachineUseCase,
  UnpairMachineUseCase,
];
