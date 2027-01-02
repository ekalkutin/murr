import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { parseCookie } from 'cookie';
import type { Request, Response } from 'express';

import type { Env } from '../../../../env.js';
import { AccountId } from '../../../../shared/kernel/index.js';

import { cookieOptions } from './cookie-options.js';

const cookieName = 'murr_known_browser';
/** Дольше браузеры cookie не хранят. */
const LIFETIME_SECONDS = 400 * 24 * 60 * 60;

type KnownBrowserToken = { sub: string; at: number };

/**
 * Помнит, что в этом браузере уже входили в аккаунт. Войти с ней нельзя: она
 * остаётся и после выхода, поэтому подписана другим ключом, чем вход.
 */
@Injectable()
export class KnownBrowserCookie {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  public async set(response: Response, accountId: AccountId): Promise<void> {
    const token = await this.jwt.signAsync(
      { sub: accountId.value, at: Date.now() },
      { secret: this.secret, expiresIn: LIFETIME_SECONDS },
    );
    response.cookie(cookieName, token, {
      ...cookieOptions(this.config),
      maxAge: LIFETIME_SECONDS * 1000,
    });
  }

  public async read(
    request: Request,
  ): Promise<{ accountId: AccountId; at: Date } | null> {
    const token = parseCookie(request.headers.cookie ?? '')[cookieName];
    if (!token) return null;

    try {
      const { sub, at } = await this.jwt.verifyAsync<KnownBrowserToken>(token, {
        secret: this.secret,
      });
      return { accountId: new AccountId(sub), at: new Date(at) };
    } catch {
      return null;
    }
  }

  private get secret(): string {
    return `${this.config.get('JWT_SECRET', { infer: true })}:known-browser`;
  }
}
