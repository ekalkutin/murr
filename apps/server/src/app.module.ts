import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';

import { envSchema } from './env.js';
import { AgentsModule } from './modules/agents/index.js';
import { IdentityModule } from './modules/identity/index.js';
import { LinksModule } from './modules/links/index.js';
import { MachinesModule } from './modules/machines/index.js';
import { PrismaModule } from './shared/database/index.js';
import {
  FallbackExceptionFilter,
  HealthController,
  KernelExceptionFilter,
  ValidationPipe,
} from './shared/http/index.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '../../.env',
      validationSchema: envSchema,
    }),
    PrismaModule,
    IdentityModule,
    MachinesModule,
    AgentsModule,
    LinksModule,
  ],
  controllers: [HealthController],
  providers: [
    // Nest проверяет фильтры с конца, поэтому общий стоит первым.
    { provide: APP_FILTER, useClass: FallbackExceptionFilter },
    { provide: APP_FILTER, useClass: KernelExceptionFilter },
    { provide: APP_PIPE, useClass: ValidationPipe },
  ],
})
export class AppModule {}
