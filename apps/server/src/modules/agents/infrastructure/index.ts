import type { Provider } from '@nestjs/common';

import {
  AgentRepository,
  AvatarImageRepository,
} from '../application/ports/index.js';

import { AgentRepositoryImpl } from './persistence/repositories/agent-repository.impl.js';
import { AvatarImageRepositoryImpl } from './persistence/repositories/avatar-image-repository.impl.js';

export const INFRASTRUCTURE_PROVIDERS: Provider[] = [
  { provide: AgentRepository, useClass: AgentRepositoryImpl },
  { provide: AvatarImageRepository, useClass: AvatarImageRepositoryImpl },
];
