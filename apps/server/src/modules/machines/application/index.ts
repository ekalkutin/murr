import type { Provider } from '@nestjs/common';

import { MachineAgentsChannel } from './machine-agents-channel.js';
import {
  CheckRuntimeOwnerUseCase,
  ConnectMachineUseCase,
  CreatePairingCodeUseCase,
  DisconnectMachineUseCase,
  FindMachineUseCase,
  FindOwnerMachinesUseCase,
  ListMachinesUseCase,
  MarkMachineSeenUseCase,
  PairMachineUseCase,
  ReportMachineRuntimesUseCase,
  ReportMachineUpdateUseCase,
  RestoreMachineUseCase,
  UnpairCurrentMachineUseCase,
  UnpairMachineUseCase,
  UpdateRuntimeUseCase,
} from './use-cases/index.js';

export const APPLICATION_PROVIDERS: Provider[] = [
  MachineAgentsChannel,
  CheckRuntimeOwnerUseCase,
  ConnectMachineUseCase,
  CreatePairingCodeUseCase,
  DisconnectMachineUseCase,
  FindMachineUseCase,
  FindOwnerMachinesUseCase,
  ListMachinesUseCase,
  MarkMachineSeenUseCase,
  PairMachineUseCase,
  ReportMachineRuntimesUseCase,
  ReportMachineUpdateUseCase,
  RestoreMachineUseCase,
  UnpairCurrentMachineUseCase,
  UnpairMachineUseCase,
  UpdateRuntimeUseCase,
];
