import { Module } from '@nestjs/common';

import { APPLICATION_PROVIDERS } from './application/index.js';
import { Executables } from './infrastructure/cli/executables.js';
import { INFRASTRUCTURE_PROVIDERS } from './infrastructure/index.js';

@Module({
  providers: [...APPLICATION_PROVIDERS, ...INFRASTRUCTURE_PROVIDERS],
  exports: [...APPLICATION_PROVIDERS, Executables],
})
export class RuntimeModule {}
