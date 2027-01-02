import {
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, expect, it } from 'vitest';

import { ChatsDatabaseTooNew } from './chats-database-too-new.exception.js';
import { MIGRATIONS } from './migrations.js';
import { openDatabase } from './open-database.js';

let folder: string;
let path: string;

const NEXT_MIGRATION =
  "ALTER TABLE deleted_agent ADD COLUMN note TEXT DEFAULT 'new'";
const migrated = [...MIGRATIONS, NEXT_MIGRATION];

const createStore = () => {
  const database = openDatabase(path);
  database.exec("INSERT INTO deleted_agent (id) VALUES ('kept')");
  database.close();
};

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'murr-chats-'));
  path = join(folder, 'murr', 'chats.db');
});

afterEach(() => rmSync(folder, { recursive: true, force: true }));

it('creates a database only its owner can read', () => {
  const database = openDatabase(path);
  database.exec("INSERT INTO deleted_agent (id) VALUES ('kept')");

  for (const file of [path, `${path}-wal`])
    expect(statSync(file).mode & 0o777).toBe(0o600);
  database.close();
});

it('applies only the new migrations and keeps the data', () => {
  createStore();

  openDatabase(path, migrated).close();
  const database = openDatabase(path, migrated);

  expect({ ...database.prepare('SELECT * FROM deleted_agent').get() }).toEqual({
    id: 'kept',
    note: 'new',
  });
  database.close();
});

it('undoes a migration that fails halfway', () => {
  createStore();
  const broken = [...MIGRATIONS, `${NEXT_MIGRATION}; DELETE FROM missing;`];

  expect(() => openDatabase(path, broken)).toThrow('missing');

  const database = openDatabase(path);
  expect({ ...database.prepare('SELECT * FROM deleted_agent').get() }).toEqual({
    id: 'kept',
  });
  database.close();
});

it('does not touch a database of a newer version', () => {
  createStore();
  openDatabase(path, migrated).close();

  expect(() => openDatabase(path)).toThrow(ChatsDatabaseTooNew);

  openDatabase(path, migrated).close();
});

it('does not replace a damaged database', () => {
  createStore();
  writeFileSync(path, 'damaged '.repeat(1000));

  expect(() => openDatabase(path)).toThrow();

  expect(readFileSync(path, 'utf8')).toContain('damaged');
});
