import type { Provider } from '@nestjs/common';

import {
  AccountRepository,
  PasswordHasher,
  SessionRepository,
} from '../application/ports/index.js';

import { PasswordHasherImpl } from './adapters/password-hasher.impl.js';
import { AccountRepositoryImpl } from './persistence/repositories/account-repository.impl.js';
import { SessionRepositoryImpl } from './persistence/repositories/session-repository.impl.js';

export const INFRASTRUCTURE_PROVIDERS: Provider[] = [
  { provide: AccountRepository, useClass: AccountRepositoryImpl },
  { provide: PasswordHasher, useClass: PasswordHasherImpl },
  { provide: SessionRepository, useClass: SessionRepositoryImpl },
];
