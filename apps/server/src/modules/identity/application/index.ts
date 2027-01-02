import type { Provider } from '@nestjs/common';

import {
  SessionEndings,
  SessionStarter,
  SignInLimits,
} from './services/index.js';
import {
  AdoptSessionUseCase,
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
  TouchSessionUseCase,
} from './use-cases/index.js';

export const APPLICATION_PROVIDERS: Provider[] = [
  SessionEndings,
  SessionStarter,
  SignInLimits,
  AdoptSessionUseCase,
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
  TouchSessionUseCase,
];
