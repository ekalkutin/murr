import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { parseCookie } from 'cookie';
import type { CookieOptions, Request, Response } from 'express';

import type { Env } from '../../../../env.js';
import { AccountId } from '../../../../shared/kernel/index.js';

const cookieName = 'murr_session';
const renewAfterSeconds = 24 * 60 * 60;

type SessionToken = {
  sub: string;
  iat: number;
};

/** Сессия хранится в JWT внутри cookie, недоступной скриптам. */
@Injectable()
export class SessionCookie {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  public async set(response: Response, accountId: string): Promise<void> {
    const token = await this.jwt.signAsync({ sub: accountId });
    const lifetimeSeconds = this.config.get('JWT_EXPIRES_IN', { infer: true });

    response.cookie(cookieName, token, {
      ...this.cookieOptions,
      maxAge: lifetimeSeconds * 1000,
    });
  }

  public clear(response: Response): void {
    response.clearCookie(cookieName, this.cookieOptions);
  }

  /** Находит аккаунт по cookie и продлевает сессию, если ей больше суток. */
  public async authenticate(
    request: Request,
    response: Response,
  ): Promise<AccountId | null> {
    const session = await this.read(request);
    if (!session) return null;

    const ageSeconds = Date.now() / 1000 - session.issuedAt;
    if (ageSeconds > renewAfterSeconds)
      await this.set(response, session.accountId.value);

    return session.accountId;
  }

  private async read(
    request: Request,
  ): Promise<{ accountId: AccountId; issuedAt: number } | null> {
    const token = parseCookie(request.headers.cookie ?? '')[cookieName];
    if (!token) return null;

    try {
      const { sub, iat } = await this.jwt.verifyAsync<SessionToken>(token);
      return { accountId: new AccountId(sub), issuedAt: iat };
    } catch {
      return null;
    }
  }

  private get cookieOptions(): CookieOptions {
    return {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.config.get('NODE_ENV', { infer: true }) === 'production',
    };
  }
}
