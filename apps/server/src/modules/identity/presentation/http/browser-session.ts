import { Injectable } from '@nestjs/common';
import type { Request, Response } from 'express';

import { UnauthenticatedException } from '../../../../shared/kernel/index.js';
import { Unauthenticated } from '../../application/exceptions/index.js';
import {
  AdoptSessionUseCase,
  AuthenticateUseCase,
  CheckSessionUseCase,
} from '../../application/use-cases/index.js';
import { ClientName } from '../../domain/value-objects/index.js';

import { KnownBrowserCookie } from './known-browser-cookie.js';
import {
  SessionCookie,
  type SessionClaims,
  type SessionRef,
} from './session-cookie.js';

/** Вход того браузера, который прислал запрос. */
@Injectable()
export class BrowserSession {
  constructor(
    private readonly cookie: SessionCookie,
    private readonly knownBrowser: KnownBrowserCookie,
    private readonly checkSession: CheckSessionUseCase,
    private readonly adoptSession: AdoptSessionUseCase,
    private readonly authenticateUseCase: AuthenticateUseCase,
  ) {}

  public async start(response: Response, session: SessionRef): Promise<void> {
    await this.cookie.set(response, session);
    await this.knownBrowser.set(response, session.accountId);
  }

  /** `null`, если вход уже закончился или его не было. */
  public async find(request: Request): Promise<SessionRef | null> {
    try {
      const claims = await this.read(request);
      await this.checkSession.execute(claims.accountId, claims.sessionId);
      return claims;
    } catch (error) {
      if (error instanceof UnauthenticatedException) return null;
      throw error;
    }
  }

  /** Находит вход и продлевает его, если прошла половина срока. */
  public async authenticate(
    request: Request,
    response: Response,
  ): Promise<SessionRef> {
    const claims = await this.read(request);
    const extend = !claims.isStored || isInSecondHalf(claims);
    await this.authenticateUseCase.execute(claims.accountId, claims.sessionId, {
      extend,
    });
    if (extend) await this.start(response, claims);
    return claims;
  }

  private async read(request: Request): Promise<SessionClaims> {
    const claims = await this.cookie.read(request);
    if (!claims) throw new Unauthenticated();

    if (!claims.isStored)
      await this.adoptSession.execute({
        id: claims.sessionId,
        accountId: claims.accountId,
        client: ClientName.fromUserAgent(request.headers['user-agent']),
        startedAt: claims.issuedAt,
        expiresAt: claims.expiresAt,
      });
    return claims;
  }
}

const isInSecondHalf = ({ issuedAt, expiresAt }: SessionClaims): boolean =>
  Date.now() > (issuedAt.getTime() + expiresAt.getTime()) / 2;
