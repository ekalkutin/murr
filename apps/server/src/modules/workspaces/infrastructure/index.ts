import type { Provider } from '@nestjs/common';

import { WorkspaceRepository } from '../application/ports/index.js';

import { WorkspaceRepositoryImpl } from './persistence/repositories/workspace-repository.impl.js';

export const INFRASTRUCTURE_PROVIDERS: Provider[] = [
  { provide: WorkspaceRepository, useClass: WorkspaceRepositoryImpl },
];
