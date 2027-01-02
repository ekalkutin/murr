import type { Provider } from '@nestjs/common';

import {
  CheckRuntimeOwnerUseCase,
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
  UpdateRuntimeUseCase,
} from './use-cases/index.js';

export const APPLICATION_PROVIDERS: Provider[] = [
  CheckRuntimeOwnerUseCase,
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
  UpdateRuntimeUseCase,
];
