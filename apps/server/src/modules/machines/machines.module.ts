import { Module } from '@nestjs/common';

import { APPLICATION_PROVIDERS } from './application/index.js';
import { MachineAgentsChannel } from './application/machine-agents-channel.js';
import {
  CheckRuntimeOwnerUseCase,
  FindMachineRuntimesUseCase,
  FindOwnerMachinesUseCase,
} from './application/use-cases/index.js';
import { INFRASTRUCTURE_PROVIDERS } from './infrastructure/index.js';
import {
  PRESENTATION_CONTROLLERS,
  PRESENTATION_PROVIDERS,
} from './presentation/index.js';

@Module({
  controllers: PRESENTATION_CONTROLLERS,
  providers: [
    ...APPLICATION_PROVIDERS,
    ...INFRASTRUCTURE_PROVIDERS,
    ...PRESENTATION_PROVIDERS,
  ],
  exports: [
    CheckRuntimeOwnerUseCase,
    FindMachineRuntimesUseCase,
    FindOwnerMachinesUseCase,
    MachineAgentsChannel,
  ],
})
export class MachinesModule {}
