import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { promisify } from 'node:util';

import { PostgreSqlContainer } from '@testcontainers/postgresql';
import type { TestProject } from 'vitest/node';

declare module 'vitest' {
  export interface ProvidedContext {
    postgresUrl: string;
  }
}

const serverRoot = join(import.meta.dirname, '..');

export default async function setup(
  project: TestProject,
): Promise<() => Promise<void>> {
  const postgres = await new PostgreSqlContainer('postgres:18').start();
  // PostgreSQL копирует template1 в каждую новую базу.
  const template = new URL(postgres.getConnectionUri());
  template.pathname = '/template1';

  await promisify(execFile)(
    join(serverRoot, 'node_modules/.bin/prisma'),
    ['db', 'migrate', '--db', template.href, '--no-advance-ref'],
    { cwd: serverRoot, env: { ...process.env, DATABASE_URL: template.href } },
  );
  project.provide('postgresUrl', postgres.getConnectionUri());

  return async () => {
    await postgres.stop();
  };
}
