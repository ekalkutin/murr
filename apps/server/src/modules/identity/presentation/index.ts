import type { Provider, Type } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';

import { AuthController } from './http/auth.controller.js';
import { SessionGuard } from './http/guards/index.js';
import { Session } from './http/session.js';

export const PRESENTATION_CONTROLLERS: Type[] = [AuthController];

export const PRESENTATION_PROVIDERS: Provider[] = [
  Session,
  { provide: APP_GUARD, useClass: SessionGuard },
];
