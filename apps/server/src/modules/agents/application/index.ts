import type { Provider } from '@nestjs/common';

import {
  ConfirmAgentDeletedUseCase,
  CreateAgentUseCase,
  DeleteAgentUseCase,
  GetAvatarImageUseCase,
  ListAgentsUseCase,
  RestoreAgentsUseCase,
  SyncMachineAgentsUseCase,
  UpdateAgentUseCase,
} from './use-cases/index.js';

export const APPLICATION_PROVIDERS: Provider[] = [
  ConfirmAgentDeletedUseCase,
  CreateAgentUseCase,
  DeleteAgentUseCase,
  GetAvatarImageUseCase,
  ListAgentsUseCase,
  RestoreAgentsUseCase,
  SyncMachineAgentsUseCase,
  UpdateAgentUseCase,
];
