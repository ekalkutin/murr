import { createHash } from 'node:crypto';

import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { parseCookie } from 'cookie';
import type { Request, Response } from 'express';

import type { Env } from '../../../../env.js';
import { AccountId, SessionId } from '../../../../shared/kernel/index.js';

import { cookieOptions } from './cookie-options.js';

const cookieName = 'murr_session';

type SessionToken = {
  sub: string;
  /** Нет у входов, которые начались, когда сервер их ещё не хранил. */
  sid?: string;
  iat: number;
  exp: number;
};

export type SessionRef = Readonly<{
  accountId: AccountId;
  sessionId: SessionId;
}>;

export type SessionClaims = SessionRef &
  Readonly<{
    isStored: boolean;
    issuedAt: Date;
    expiresAt: Date;
  }>;

/** Номер входа лежит в JWT внутри cookie, недоступной скриптам. */
@Injectable()
export class SessionCookie {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  public async set(response: Response, session: SessionRef): Promise<void> {
    const token = await this.jwt.signAsync({
      sub: session.accountId.value,
      sid: session.sessionId.value,
    });
    const lifetimeSeconds = this.config.get('JWT_EXPIRES_IN', { infer: true });

    response.cookie(cookieName, token, {
      ...cookieOptions(this.config),
      maxAge: lifetimeSeconds * 1000,
    });
  }

  public clear(response: Response): void {
    response.clearCookie(cookieName, cookieOptions(this.config));
  }

  public async read(request: Request): Promise<SessionClaims | null> {
    const token = parseCookie(request.headers.cookie ?? '')[cookieName];
    if (!token) return null;

    try {
      const { sub, sid, iat, exp } =
        await this.jwt.verifyAsync<SessionToken>(token);
      return {
        accountId: new AccountId(sub),
        sessionId: new SessionId(sid ?? idFromToken(token)),
        isStored: sid !== undefined,
        issuedAt: new Date(iat * 1000),
        expiresAt: new Date(exp * 1000),
      };
    } catch {
      return null;
    }
  }
}

/** У одной cookie всегда один номер, поэтому закончить можно и такой вход. */
const idFromToken = (token: string): string =>
  createHash('sha256')
    .update(token)
    .digest('hex')
    .replace(/^(.{8})(.{4})(.{4})(.{4})(.{12}).*$/, '$1-$2-$3-$4-$5');
