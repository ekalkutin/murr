import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { WsAdapter } from '@nestjs/platform-ws';

import { API_PREFIX } from '@murr/contracts/server/address';

import type { Env } from './env.js';

// Вместе с агентом приходят его картинка и инструкции. Столько же пропускает nginx.
const JSON_BODY_LIMIT = '1mb';

export const configureApp = (app: NestExpressApplication): void => {
  const config = app.get(ConfigService<Env, true>);
  app.set('trust proxy', config.get('TRUSTED_PROXIES', { infer: true }));
  app.setGlobalPrefix(API_PREFIX);
  app.useBodyParser('json', { limit: JSON_BODY_LIMIT });
  app.useWebSocketAdapter(new WsAdapter(app));
};
