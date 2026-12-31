import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import postgres from '@prisma/orm-postgres/runtime';
import { contractFromJson } from '@prisma/orm-postgres/static';

import type { Env } from '../env.js';

import type { Contract } from './contract.js';
import contractJson from './contract.json' with { type: 'json' };

const contract = contractFromJson<Contract>(contractJson);

const createClient = (url: string) => postgres({ contract, url });

@Injectable()
export class PrismaService implements OnModuleDestroy {
  readonly client: ReturnType<typeof createClient>;

  constructor(config: ConfigService<Env, true>) {
    this.client = createClient(config.get('DATABASE_URL', { infer: true }));
  }

  async onModuleDestroy(): Promise<void> {
    await this.client.close();
  }
}
