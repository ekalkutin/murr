import type { Provider } from '@nestjs/common';

import {
  AgentDeletionRepository,
  AgentRepository,
} from '../application/ports/index.js';

import { AgentDeletionRepositoryImpl } from './persistence/repositories/agent-deletion-repository.impl.js';
import { AgentRepositoryImpl } from './persistence/repositories/agent-repository.impl.js';

export const INFRASTRUCTURE_PROVIDERS: Provider[] = [
  { provide: AgentDeletionRepository, useClass: AgentDeletionRepositoryImpl },
  { provide: AgentRepository, useClass: AgentRepositoryImpl },
];
