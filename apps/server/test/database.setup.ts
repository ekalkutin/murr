import { randomUUID } from 'node:crypto';

import { Client } from 'pg';
import { afterAll, inject } from 'vitest';

const executeSql = async (sql: string): Promise<void> => {
  const client = new Client({ connectionString: inject('postgresUrl') });
  await client.connect();
  try {
    await client.query(sql);
  } finally {
    await client.end();
  }
};

const databaseName = `test_${randomUUID().replaceAll('-', '')}`;
await executeSql(`CREATE DATABASE ${databaseName}`);

const url = new URL(inject('postgresUrl'));
url.pathname = `/${databaseName}`;
process.env.DATABASE_URL = url.href;
process.env.JWT_SECRET = randomUUID();

afterAll(() => executeSql(`DROP DATABASE ${databaseName} WITH (FORCE)`));
