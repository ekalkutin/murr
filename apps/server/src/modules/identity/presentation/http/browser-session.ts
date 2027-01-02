import { Injectable } from '@nestjs/common';
import type { Request, Response } from 'express';

import { UnauthenticatedException } from '../../../../shared/kernel/index.js';
import { Unauthenticated } from '../../application/exceptions/index.js';
import {
  AdoptSessionUseCase,
  CheckSessionUseCase,
  TouchSessionUseCase,
} from '../../application/use-cases/index.js';
import type { Session } from '../../domain/entities/index.js';
import { ClientName } from '../../domain/value-objects/index.js';

import { KnownBrowserCookie } from './known-browser-cookie.js';
import { SessionCookie, type SessionClaims } from './session-cookie.js';

/** Вход того браузера, который прислал запрос. */
@Injectable()
export class BrowserSession {
  constructor(
    private readonly cookie: SessionCookie,
    private readonly knownBrowser: KnownBrowserCookie,
    private readonly checkSession: CheckSessionUseCase,
    private readonly adoptSession: AdoptSessionUseCase,
    private readonly touchSession: TouchSessionUseCase,
  ) {}

  public async start(response: Response, session: Session): Promise<void> {
    await this.cookie.set(response, session);
    await this.knownBrowser.set(response, session.accountId);
  }

  public async find(request: Request): Promise<Session | null> {
    const claims = await this.cookie.read(request);
    if (!claims) return null;

    try {
      return await this.restore(request, claims);
    } catch (error) {
      if (error instanceof UnauthenticatedException) return null;
      throw error;
    }
  }

  /** Находит вход и продлевает его, если прошла половина срока. */
  public async authenticate(
    request: Request,
    response: Response,
  ): Promise<Session> {
    const claims = await this.cookie.read(request);
    if (!claims) throw new Unauthenticated();

    const session = await this.restore(request, claims);
    const extend = !claims.isStored || isInSecondHalf(claims);
    await this.touchSession.execute(session, { extend });
    if (extend) await this.start(response, session);
    return session;
  }

  private restore(request: Request, claims: SessionClaims): Promise<Session> {
    const { accountId, sessionId, isStored, issuedAt, expiresAt } = claims;
    if (isStored) return this.checkSession.execute(accountId, sessionId);

    return this.adoptSession.execute({
      id: sessionId,
      accountId,
      client: ClientName.fromUserAgent(request.headers['user-agent']),
      startedAt: issuedAt,
      expiresAt,
    });
  }
}

const isInSecondHalf = ({ issuedAt, expiresAt }: SessionClaims): boolean =>
  Date.now() > (issuedAt.getTime() + expiresAt.getTime()) / 2;
