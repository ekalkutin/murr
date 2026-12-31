import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import postgres, { type PostgresClient } from '@prisma/orm-postgres/runtime';
import { contractFromJson } from '@prisma/orm-postgres/static';

import type { Env } from '../../env.js';

import type { Contract } from './generated/contract.js';
import contractJson from './generated/contract.json' with { type: 'json' };

const contract = contractFromJson<Contract>(contractJson);

@Injectable()
export class PrismaService implements OnModuleDestroy {
  readonly client: PostgresClient<Contract>;

  constructor(config: ConfigService<Env, true>) {
    this.client = postgres({
      contract,
      url: config.get('DATABASE_URL', { infer: true }),
    });
  }

  async onModuleDestroy(): Promise<void> {
    await this.client.close();
  }
}
