import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { parseCookie } from 'cookie';
import type { CookieOptions, Request, Response } from 'express';

import type { Env } from '../../../../env.js';
import { AccountId } from '../../../../shared/kernel/index.js';

const cookieName = 'murr_session';

type SessionToken = {
  sub: string;
  iat: number;
  exp: number;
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

  /** Находит аккаунт по cookie и продлевает сессию, если прошла половина её срока. */
  public async authenticate(
    request: Request,
    response: Response,
  ): Promise<AccountId | null> {
    const session = await this.read(request);
    if (!session) return null;

    const { accountId, renewAt } = session;
    if (Date.now() > renewAt) await this.set(response, accountId.value);

    return accountId;
  }

  private async read(
    request: Request,
  ): Promise<{ accountId: AccountId; renewAt: number } | null> {
    const token = parseCookie(request.headers.cookie ?? '')[cookieName];
    if (!token) return null;

    try {
      const { sub, iat, exp } = await this.jwt.verifyAsync<SessionToken>(token);
      const middleSeconds = (iat + exp) / 2;
      return {
        accountId: new AccountId(sub),
        renewAt: middleSeconds * 1000,
      };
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
