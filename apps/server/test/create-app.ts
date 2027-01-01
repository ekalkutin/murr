import type { INestApplication, Type } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';

export const createApp = async (
  controllers: Type[] = [],
): Promise<INestApplication> => {
  const module = await Test.createTestingModule({
    imports: [AppModule],
    controllers,
  }).compile();
  const app = module.createNestApplication({ logger: false });
  configureApp(app);
  await app.listen(0, '127.0.0.1');

  return app;
};
