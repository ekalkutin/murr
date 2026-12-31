import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';

import type { Env } from '../../env.js';
import { WorkspacesModule } from '../workspaces/index.js';

import { APPLICATION_PROVIDERS } from './application/index.js';
import { INFRASTRUCTURE_PROVIDERS } from './infrastructure/index.js';
import {
  PRESENTATION_CONTROLLERS,
  PRESENTATION_PROVIDERS,
} from './presentation/index.js';

@Module({
  imports: [
    WorkspacesModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        secret: config.get('JWT_SECRET', { infer: true }),
        signOptions: {
          expiresIn: config.get('JWT_EXPIRES_IN', { infer: true }),
        },
      }),
    }),
  ],
  controllers: PRESENTATION_CONTROLLERS,
  providers: [
    ...APPLICATION_PROVIDERS,
    ...INFRASTRUCTURE_PROVIDERS,
    ...PRESENTATION_PROVIDERS,
  ],
})
export class IdentityModule {}
