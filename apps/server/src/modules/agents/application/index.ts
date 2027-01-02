import type { Provider } from '@nestjs/common';

import {
  CreateAgentUseCase,
  DeleteAgentUseCase,
  GetAvatarImageUseCase,
  ListAgentsUseCase,
  UpdateAgentUseCase,
} from './use-cases/index.js';

export const APPLICATION_PROVIDERS: Provider[] = [
  CreateAgentUseCase,
  DeleteAgentUseCase,
  GetAvatarImageUseCase,
  ListAgentsUseCase,
  UpdateAgentUseCase,
];
