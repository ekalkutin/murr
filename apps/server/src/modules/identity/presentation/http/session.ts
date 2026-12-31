import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { parseCookie } from 'cookie';
import type { CookieOptions, Request, Response } from 'express';

import type { Env } from '../../../../env.js';
import { AccountId } from '../../../../shared/kernel/index.js';

const cookieName = 'murr_session';

/** Сессия хранится в JWT внутри cookie, недоступной скриптам. */
@Injectable()
export class Session {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  public async start(response: Response, accountId: AccountId): Promise<void> {
    const token = await this.jwt.signAsync({ sub: accountId.value });
    const lifetimeSeconds = this.config.get('JWT_EXPIRES_IN', { infer: true });

    response.cookie(cookieName, token, {
      ...this.cookieOptions,
      maxAge: lifetimeSeconds * 1000,
    });
  }

  public end(response: Response): void {
    response.clearCookie(cookieName, this.cookieOptions);
  }

  public async findAccountId(request: Request): Promise<AccountId | null> {
    const token = parseCookie(request.headers.cookie ?? '')[cookieName];
    if (!token) return null;

    try {
      const { sub } = await this.jwt.verifyAsync<{ sub: string }>(token);
      return new AccountId(sub);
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
