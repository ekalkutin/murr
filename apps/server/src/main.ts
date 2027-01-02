import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';

import { AppModule } from './app.module.js';
import { configureApp } from './configure-app.js';
import type { Env } from './env.js';

const app = await NestFactory.create<NestExpressApplication>(AppModule);
const config = app.get(ConfigService<Env, true>);

configureApp(app);
app.enableShutdownHooks();

await app.listen(config.get('PORT', { infer: true }));
