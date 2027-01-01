import type { Provider } from '@nestjs/common';

import {
  CreatePersonalWorkspaceUseCase,
  EnsureWorkspaceMemberUseCase,
  ListWorkspacesUseCase,
} from './use-cases/index.js';

export const APPLICATION_PROVIDERS: Provider[] = [
  CreatePersonalWorkspaceUseCase,
  EnsureWorkspaceMemberUseCase,
  ListWorkspacesUseCase,
];
