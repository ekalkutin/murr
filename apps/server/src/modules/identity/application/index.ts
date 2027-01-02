import type { Provider } from '@nestjs/common';

import {
  ActiveSessions,
  SessionEndings,
  SessionStarter,
  SignInLimits,
} from './services/index.js';
import {
  AdoptSessionUseCase,
  AuthenticateUseCase,
  CheckSessionUseCase,
  ConfirmNewDeviceUseCase,
  DisownNewDeviceUseCase,
  EndAllSessionsUseCase,
  EndExpiredSessionsUseCase,
  EndSessionUseCase,
  FindNewDevicesUseCase,
  GetCurrentAccountUseCase,
  SignInUseCase,
  SignUpUseCase,
} from './use-cases/index.js';

export const APPLICATION_PROVIDERS: Provider[] = [
  ActiveSessions,
  SessionEndings,
  SessionStarter,
  SignInLimits,
  AdoptSessionUseCase,
  AuthenticateUseCase,
  CheckSessionUseCase,
  ConfirmNewDeviceUseCase,
  DisownNewDeviceUseCase,
  EndAllSessionsUseCase,
  EndExpiredSessionsUseCase,
  EndSessionUseCase,
  FindNewDevicesUseCase,
  GetCurrentAccountUseCase,
  SignInUseCase,
  SignUpUseCase,
];
