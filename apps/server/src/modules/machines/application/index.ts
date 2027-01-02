import type { Provider } from '@nestjs/common';

import { MachineAgentsChannel } from './machine-agents-channel.js';
import { MachineLinksChannel } from './machine-links-channel.js';
import {
  CancelRuntimeUpdateUseCase,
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
  MachineLinksChannel,
  CancelRuntimeUpdateUseCase,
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
