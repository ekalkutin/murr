import { join } from 'node:path';

import { createPostgresControlClient } from '@prisma/orm-postgres/control';

import contract from './generated/contract.json' with { type: 'json' };

const serverRoot = join(import.meta.dirname, '../../..');

export const migrateDatabase = async (databaseUrl: string): Promise<number> => {
  const client = createPostgresControlClient({ connection: databaseUrl });

  try {
    const result = await client.migrate({
      contract,
      migrationsDir: join(serverRoot, 'migrations'),
      invocation: { cwd: serverRoot, configPath: undefined, dbGiven: true },
    });
    if (!result.ok) throw result.failure;

    return result.value.migrationsApplied;
  } finally {
    await client.close();
  }
};
