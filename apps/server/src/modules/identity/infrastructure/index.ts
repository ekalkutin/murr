import type { Provider } from '@nestjs/common';

import {
  AccountRepository,
  PasswordHasher,
} from '../application/ports/index.js';

import { PasswordHasherImpl } from './adapters/password-hasher.impl.js';
import { AccountRepositoryImpl } from './persistence/repositories/account-repository.impl.js';

export const INFRASTRUCTURE_PROVIDERS: Provider[] = [
  { provide: AccountRepository, useClass: AccountRepositoryImpl },
  { provide: PasswordHasher, useClass: PasswordHasherImpl },
];
