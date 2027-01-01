import type { INestApplication } from '@nestjs/common';
import { WsAdapter } from '@nestjs/platform-ws';

import { API_PREFIX } from '@murr/contracts/server/address';

export const configureApp = (app: INestApplication): void => {
  app.setGlobalPrefix(API_PREFIX);
  app.useWebSocketAdapter(new WsAdapter(app));
};
