import type { Provider, Type } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';

import { ExpiredSessionsListener } from './expired-sessions.listener.js';
import { AuthController } from './http/auth.controller.js';
import { BrowserSession } from './http/browser-session.js';
import { SessionGuard } from './http/guards/index.js';
import { KnownBrowserCookie } from './http/known-browser-cookie.js';
import { SessionCookie } from './http/session-cookie.js';

export const PRESENTATION_CONTROLLERS: Type[] = [AuthController];

export const PRESENTATION_PROVIDERS: Provider[] = [
  BrowserSession,
  ExpiredSessionsListener,
  KnownBrowserCookie,
  SessionCookie,
  { provide: APP_GUARD, useClass: SessionGuard },
];
