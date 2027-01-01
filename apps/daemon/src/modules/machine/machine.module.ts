import { Module } from '@nestjs/common';

import { APPLICATION_PROVIDERS } from './application/index.js';
import { PairingStore } from './application/ports/index.js';
import { INFRASTRUCTURE_PROVIDERS } from './infrastructure/index.js';

@Module({
  providers: [...APPLICATION_PROVIDERS, ...INFRASTRUCTURE_PROVIDERS],
  exports: [...APPLICATION_PROVIDERS, PairingStore],
})
export class MachineModule {}
