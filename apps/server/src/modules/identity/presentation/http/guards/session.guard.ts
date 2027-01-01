import {
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Response } from 'express';

import {
  IS_PUBLIC_KEY,
  type AuthenticatedRequest,
} from '../../../../../shared/http/index.js';
import { Unauthenticated } from '../../../application/exceptions/index.js';
import { SessionCookie } from '../session-cookie.js';

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessionCookie: SessionCookie,
  ) {}

  public async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const http = context.switchToHttp();
    const request = http.getRequest<AuthenticatedRequest>();
    const accountId = await this.sessionCookie.authenticate(
      request,
      http.getResponse<Response>(),
    );
    if (!accountId) throw new Unauthenticated();

    request.accountId = accountId;
    return true;
  }
}
