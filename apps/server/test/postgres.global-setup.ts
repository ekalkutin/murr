import { PostgreSqlContainer } from '@testcontainers/postgresql';
import type { TestProject } from 'vitest/node';

import { migrateDatabase } from '../src/shared/database/migrate-database.js';

declare module 'vitest' {
  export interface ProvidedContext {
    postgresUrl: string;
  }
}

export default async function setup(
  project: TestProject,
): Promise<() => Promise<void>> {
  const postgres = await new PostgreSqlContainer('postgres:18').start();
  // PostgreSQL копирует template1 в каждую новую базу.
  const template = new URL(postgres.getConnectionUri());
  template.pathname = '/template1';

  await migrateDatabase(template.href);
  project.provide('postgresUrl', postgres.getConnectionUri());

  return async () => {
    await postgres.stop();
  };
}
