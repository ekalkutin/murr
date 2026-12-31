import type { Provider } from '@nestjs/common';

import {
  GetCurrentAccountUseCase,
  SignInUseCase,
  SignUpUseCase,
} from './use-cases/index.js';

export const APPLICATION_PROVIDERS: Provider[] = [
  GetCurrentAccountUseCase,
  SignInUseCase,
  SignUpUseCase,
];
