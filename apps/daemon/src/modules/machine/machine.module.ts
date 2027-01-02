import { Module } from '@nestjs/common';

import { RuntimeModule } from '../runtime/index.js';
import { UpdateModule } from '../update/index.js';

import { APPLICATION_PROVIDERS } from './application/index.js';
import { INFRASTRUCTURE_PROVIDERS } from './infrastructure/index.js';

@Module({
  imports: [RuntimeModule, UpdateModule],
  providers: [...APPLICATION_PROVIDERS, ...INFRASTRUCTURE_PROVIDERS],
  exports: APPLICATION_PROVIDERS,
})
export class MachineModule {}
