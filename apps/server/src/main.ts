import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { WsAdapter } from '@nestjs/platform-ws';

import { AppModule } from './app.module.js';
import type { Env } from './env.js';
import { API_PREFIX } from './shared/http/index.js';

const app = await NestFactory.create(AppModule);
const config = app.get(ConfigService<Env, true>);

app.setGlobalPrefix(API_PREFIX);
app.useWebSocketAdapter(new WsAdapter(app));
app.enableShutdownHooks();

await app.listen(config.get('PORT', { infer: true }));
