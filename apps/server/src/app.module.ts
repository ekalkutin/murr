import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER } from '@nestjs/core';

import { envSchema } from './env.js';
import { PrismaModule } from './shared/database/index.js';
import { KernelExceptionFilter } from './shared/http/index.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '../../.env',
      validationSchema: envSchema,
    }),
    PrismaModule,
  ],
  providers: [{ provide: APP_FILTER, useClass: KernelExceptionFilter }],
})
export class AppModule {}
