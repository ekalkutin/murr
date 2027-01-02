import type { Provider } from '@nestjs/common';

import { AgentRepository } from '../application/ports/index.js';

import { AgentRepositoryImpl } from './persistence/repositories/agent-repository.impl.js';

export const INFRASTRUCTURE_PROVIDERS: Provider[] = [
  { provide: AgentRepository, useClass: AgentRepositoryImpl },
];
