import type { ConfigService } from '@nestjs/config';
import type { CookieOptions } from 'express';

import type { Env } from '../../../../env.js';

export const cookieOptions = (
  config: ConfigService<Env, true>,
): CookieOptions => ({
  httpOnly: true,
  sameSite: 'lax',
  secure: config.get('NODE_ENV', { infer: true }) === 'production',
});
