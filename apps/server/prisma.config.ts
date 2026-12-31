import { existsSync } from 'node:fs';
import { loadEnvFile } from 'node:process';

import { defineConfig as ormConfig } from '@prisma/orm-postgres/config';
import { definePrismaConfig } from 'prisma/config';

const envFile = '../../.env';
if (existsSync(envFile)) loadEnvFile(envFile);

export default definePrismaConfig({
  orm: ormConfig({
    contract: './src/**/*.prisma',
    output: './src/shared/database/generated',
    db: { connection: process.env.DATABASE_URL! },
  }),
});
