import { Module } from '@nestjs/common';

import { IdentityModule } from '../identity/index.js';
import { MachinesModule } from '../machines/index.js';

import { APPLICATION_PROVIDERS } from './application/index.js';
import { INFRASTRUCTURE_PROVIDERS } from './infrastructure/index.js';
import {
  PRESENTATION_CONTROLLERS,
  PRESENTATION_PROVIDERS,
} from './presentation/index.js';

@Module({
  imports: [IdentityModule, MachinesModule],
  controllers: PRESENTATION_CONTROLLERS,
  providers: [
    ...APPLICATION_PROVIDERS,
    ...INFRASTRUCTURE_PROVIDERS,
    ...PRESENTATION_PROVIDERS,
  ],
})
export class LinksModule {}
