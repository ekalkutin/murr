import type { Type } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';

import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';

export const createApp = async (
  controllers: Type[] = [],
): Promise<NestExpressApplication> => {
  const module = await Test.createTestingModule({
    imports: [AppModule],
    controllers,
  }).compile();
  const app = module.createNestApplication<NestExpressApplication>({
    logger: false,
  });
  configureApp(app);
  await app.listen(0, '127.0.0.1');

  return app;
};
