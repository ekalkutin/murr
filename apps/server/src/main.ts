import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';

import { AppModule } from './app.module.js';
import type { Env } from './env.js';

const app = await NestFactory.create(AppModule);
const config = app.get(ConfigService<Env, true>);

app.setGlobalPrefix('api');
app.enableShutdownHooks();

await app.listen(config.get('PORT', { infer: true }));
