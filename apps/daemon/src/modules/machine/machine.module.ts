import { Module } from '@nestjs/common';

import { UpdateModule } from '../update/index.js';

import { APPLICATION_PROVIDERS } from './application/index.js';
import { INFRASTRUCTURE_PROVIDERS } from './infrastructure/index.js';

@Module({
  imports: [UpdateModule],
  providers: [...APPLICATION_PROVIDERS, ...INFRASTRUCTURE_PROVIDERS],
  exports: APPLICATION_PROVIDERS,
})
export class MachineModule {}
