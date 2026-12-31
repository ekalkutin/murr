import { Module } from '@nestjs/common';

import { APPLICATION_PROVIDERS } from './application/index.js';
import { CreatePersonalWorkspaceUseCase } from './application/use-cases/index.js';
import { INFRASTRUCTURE_PROVIDERS } from './infrastructure/index.js';
import { PRESENTATION_CONTROLLERS } from './presentation/index.js';

@Module({
  controllers: PRESENTATION_CONTROLLERS,
  providers: [...APPLICATION_PROVIDERS, ...INFRASTRUCTURE_PROVIDERS],
  exports: [CreatePersonalWorkspaceUseCase],
})
export class WorkspacesModule {}
