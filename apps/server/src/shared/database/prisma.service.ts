import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import postgres, { type PostgresClient } from '@prisma/orm-postgres/runtime';
import { contractFromJson } from '@prisma/orm-postgres/static';

import type { Env } from '../../env.js';

import type { Contract } from './generated/contract.js';
import contractJson from './generated/contract.json' with { type: 'json' };

const contract = contractFromJson<Contract>(contractJson);

/** Запись разрешает только транзакция из `Database.transaction()`. */
const readOnlyByDefault = (databaseUrl: string): string => {
  const url = new URL(databaseUrl);
  const options = url.searchParams.get('options') ?? '';
  url.searchParams.set(
    'options',
    `${options} -c default_transaction_read_only=on`.trim(),
  );

  return url.href;
};

@Injectable()
export class PrismaService implements OnModuleDestroy {
  readonly client: PostgresClient<Contract>;

  constructor(config: ConfigService<Env, true>) {
    this.client = postgres({
      contract,
      url: readOnlyByDefault(config.get('DATABASE_URL', { infer: true })),
    });
  }

  public async onModuleDestroy(): Promise<void> {
    await this.client.close();
  }
}
