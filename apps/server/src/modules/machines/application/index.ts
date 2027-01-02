import type { Provider } from '@nestjs/common';

import {
  CancelRuntimeUpdateUseCase,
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
  CancelRuntimeUpdateUseCase,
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
