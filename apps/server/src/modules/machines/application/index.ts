import type { Provider } from '@nestjs/common';

import {
  ConnectMachineUseCase,
  CreatePairingCodeUseCase,
  DisconnectMachineUseCase,
  ListMachinesUseCase,
  MarkMachineSeenUseCase,
  PairMachineUseCase,
  ReportMachineRuntimesUseCase,
  ReportMachineUpdateUseCase,
  UnpairCurrentMachineUseCase,
  UnpairMachineUseCase,
} from './use-cases/index.js';

export const APPLICATION_PROVIDERS: Provider[] = [
  ConnectMachineUseCase,
  CreatePairingCodeUseCase,
  DisconnectMachineUseCase,
  ListMachinesUseCase,
  MarkMachineSeenUseCase,
  PairMachineUseCase,
  ReportMachineRuntimesUseCase,
  ReportMachineUpdateUseCase,
  UnpairCurrentMachineUseCase,
  UnpairMachineUseCase,
];
