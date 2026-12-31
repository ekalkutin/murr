import { Logger } from '@nestjs/common';

import { envSchema } from './env.js';
import { migrateDatabase } from './shared/database/migrate-database.js';

const { DATABASE_URL } = envSchema
  .pick({ DATABASE_URL: true })
  .parse(process.env);
const applied = await migrateDatabase(DATABASE_URL);

new Logger('Migrations').log(`Applied: ${applied}`);
