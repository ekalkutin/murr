import type { Provider } from '@nestjs/common';

import {
  CreatePersonalWorkspaceUseCase,
  ListWorkspacesUseCase,
} from './use-cases/index.js';

export const APPLICATION_PROVIDERS: Provider[] = [
  CreatePersonalWorkspaceUseCase,
  ListWorkspacesUseCase,
];
