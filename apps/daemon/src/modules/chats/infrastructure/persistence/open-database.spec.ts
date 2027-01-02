import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { afterEach, beforeEach, expect, it } from 'vitest';

import {
  ChatsBackupFailed,
  ChatsDatabaseMissing,
  ChatsDatabaseTooNew,
  ChatsOfAnotherMachine,
} from './chats-database.exceptions.js';
import { MIGRATIONS } from './migrations.js';
import {
  deleteDatabase,
  openDatabase,
  tryOpenDatabase,
} from './open-database.js';

const lock = { isAcquired: true };
const machineId = crypto.randomUUID();
const open = (migrations?: readonly string[], file = path) =>
  openDatabase({ path: file, machineId, lock, migrations });

let folder: string;
let path: string;

const NEXT_MIGRATION =
  "ALTER TABLE deleted_agent ADD COLUMN note TEXT DEFAULT 'new'";
const migrated = [...MIGRATIONS, NEXT_MIGRATION];

const createStore = () => {
  const database = open();
  database.exec("INSERT INTO deleted_agent (id) VALUES ('kept')");
  database.close();
};

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'murr-chats-'));
  path = join(folder, 'murr', 'chats.db');
});

afterEach(() => rmSync(folder, { recursive: true, force: true }));

it('creates a database only its owner can read', () => {
  const database = open();
  database.exec("INSERT INTO deleted_agent (id) VALUES ('kept')");

  for (const file of [path, `${path}-wal`])
    expect(statSync(file).mode & 0o777).toBe(0o600);
  database.close();
});

it('applies only the new migrations and keeps the data', () => {
  createStore();

  open(migrated).close();
  const database = open(migrated);

  expect({ ...database.prepare('SELECT * FROM deleted_agent').get() }).toEqual({
    id: 'kept',
    note: 'new',
  });
  database.close();
});

it('undoes a migration that fails halfway', () => {
  createStore();
  const broken = [...MIGRATIONS, `${NEXT_MIGRATION}; DELETE FROM missing;`];

  expect(() => open(broken)).toThrow('missing');

  const database = open();
  expect({ ...database.prepare('SELECT * FROM deleted_agent').get() }).toEqual({
    id: 'kept',
  });
  database.close();
});

it('does not touch a database of a newer version', () => {
  createStore();
  open(migrated).close();

  expect(() => open()).toThrow(ChatsDatabaseTooNew);

  open(migrated).close();
});

it('does not replace a damaged database', () => {
  createStore();
  writeFileSync(path, 'damaged '.repeat(1000));

  expect(() => open()).toThrow();

  expect(readFileSync(path, 'utf8')).toContain('damaged');
});

const modeOf = (file: string) => statSync(file).mode & 0o777;
const count = (database: DatabaseSync, table: string) =>
  database.prepare(`SELECT count(*) AS count FROM ${table}`).get()?.count;
const addChat = (database: DatabaseSync) =>
  database.exec(`
    INSERT INTO chat (id, agent_id, title, created_at, updated_at)
      VALUES ('chat', 'agent', 'Title', 'now', 'now');
    INSERT INTO run (id, chat_id, position, status, started_at)
      VALUES ('run', 'chat', 0, 'completed', 'now');
    INSERT INTO item (id, chat_id, run_id, position, kind, created_at)
      VALUES ('item', 'chat', 'run', 1, 'action', 'now');
  `);
const REBUILD_CHAT = `
  CREATE TABLE new_chat AS SELECT * FROM chat;
  DROP TABLE chat;
  CREATE TABLE chat (id TEXT PRIMARY KEY, title TEXT NOT NULL) STRICT;
  INSERT INTO chat SELECT id, title FROM new_chat;
  DROP TABLE new_chat;`;

it('keeps runs and items when a migration creates the chat table again', () => {
  const database = open();
  addChat(database);
  database.close();

  const updated = open([...MIGRATIONS, REBUILD_CHAT]);

  expect(['chat', 'run', 'item'].map((table) => count(updated, table))).toEqual(
    [1, 1, 1],
  );
  updated.exec('DELETE FROM chat');
  expect(count(updated, 'item')).toBe(0);
  updated.close();
});

it('undoes a migration that leaves items without their chat', () => {
  const database = open();
  addChat(database);
  database.close();

  expect(() => open([...MIGRATIONS, 'DELETE FROM chat'])).toThrow(
    'without their chat',
  );

  const untouched = open();
  expect(count(untouched, 'chat')).toBe(1);
  untouched.close();
});

it('neither opens nor changes the chats of another machine', () => {
  const database = open();
  addChat(database);
  database.close();

  for (const migrations of [MIGRATIONS, migrated])
    expect(() =>
      openDatabase({ path, machineId: crypto.randomUUID(), lock, migrations }),
    ).toThrow(ChatsOfAnotherMachine);

  const own = open();
  expect(count(own, 'chat')).toBe(1);
  own.close();
});

it('restricts access to files that already exist', () => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, '');
  chmodSync(path, 0o644);
  chmodSync(dirname(path), 0o755);

  const database = open();

  expect([path, `${path}-wal`, dirname(path)].map(modeOf)).toEqual([
    0o600, 0o600, 0o700,
  ]);
  database.close();
});

it('does not replace a missing database while its latest changes are left', () => {
  const database = open();
  addChat(database);
  const wal = readFileSync(`${path}-wal`);
  database.close();
  rmSync(path);
  writeFileSync(`${path}-wal`, wal);

  expect(() => open()).toThrow(ChatsDatabaseMissing);

  expect(existsSync(path)).toBe(false);
  expect(readFileSync(`${path}-wal`)).toEqual(wal);
});

it('keeps one backup from before the latest migration, with changes from WAL', () => {
  const backup = `${path}.backup`;
  const database = open();
  expect(existsSync(backup)).toBe(false);
  addChat(database);
  // Как после падения: изменения остались только в WAL.
  const crashed = join(folder, 'crashed', 'chats.db');
  mkdirSync(dirname(crashed));
  for (const suffix of ['', '-wal'])
    copyFileSync(`${path}${suffix}`, `${crashed}${suffix}`);
  database.close();

  open(migrated, crashed).close();
  const first = new DatabaseSync(`${crashed}.backup`);
  expect(count(first, 'item')).toBe(1);
  expect({ ...first.prepare('PRAGMA user_version').get() }).toEqual({
    user_version: MIGRATIONS.length,
  });
  first.close();
  expect(modeOf(`${crashed}.backup`)).toBe(0o600);

  open([...migrated, 'DELETE FROM item'], crashed).close();
  const second = new DatabaseSync(`${crashed}.backup`);
  expect({ ...second.prepare('PRAGMA user_version').get() }).toEqual({
    user_version: migrated.length,
  });
  second.close();
  expect(
    readdirSync(dirname(crashed)).filter((file) => file.includes('backup')),
  ).toEqual(['chats.db.backup']);
});

it('does not migrate without a backup', () => {
  createStore();
  // Папку нельзя заменить файлом.
  mkdirSync(join(`${path}.backup`, 'occupied'), { recursive: true });

  expect(() => open(migrated)).toThrow(ChatsBackupFailed);

  const database = open();
  expect({ ...database.prepare('SELECT * FROM deleted_agent').get() }).toEqual({
    id: 'kept',
  });
  database.close();
});

it('does not apply a migration that another process has just applied', () => {
  createStore();
  let isOtherDone = false;
  // Другой процесс успевает между чтением версии и миграцией.
  const racing = new Proxy(migrated, {
    get: (target, key) => {
      if (key === 'length' && !isOtherDone) {
        isOtherDone = true;
        open(migrated).close();
      }
      return Reflect.get(target, key);
    },
  });

  const database = open(racing);

  expect({ ...database.prepare('SELECT * FROM deleted_agent').get() }).toEqual({
    id: 'kept',
    note: 'new',
  });
  database.close();
});

it('allows one active run in a chat', () => {
  const database = open();
  addChat(database);
  const addRun = (id: string, position: number) =>
    database.exec(`INSERT INTO run (id, chat_id, position, status, started_at)
      VALUES ('${id}', 'chat', ${position}, 'running', 'now')`);

  addRun('first', 2);
  expect(() => addRun('second', 3)).toThrow('UNIQUE');
  database.close();
});

it('opens and deletes nothing without the lock', () => {
  createStore();
  const free = { isAcquired: false };
  const options = { path, machineId, lock: free };

  expect(() => openDatabase(options)).toThrow('DaemonLock');
  expect(() => tryOpenDatabase(options)).toThrow('DaemonLock');
  expect(() => deleteDatabase(path, free)).toThrow('DaemonLock');
  expect(existsSync(path)).toBe(true);
});

it('tries again when another process holds the database', () => {
  let isHeld = true;
  const migrations = new Proxy(MIGRATIONS, {
    get: (target, key) => {
      if (key === 'length' && isHeld) {
        isHeld = false;
        throw Object.assign(new Error('database is locked'), { errcode: 5 });
      }
      return Reflect.get(target, key);
    },
  });

  open(migrations).close();
});

const breakings: [string, () => void][] = [
  ['newer', () => open(migrated).close()],
  ['damaged', () => writeFileSync(path, 'damaged '.repeat(1000))],
  ['missing', () => rmSync(path)],
  ['without a folder', () => rmSync(dirname(path), { recursive: true })],
];

it.each(breakings)(
  'returns the problem instead of throwing when the database is %s',
  (name, damage) => {
    createStore();
    writeFileSync(`${path}.backup`, 'chats');
    damage();
    // На месте папки файл: создать базу негде.
    if (name === 'without a folder') writeFileSync(dirname(path), '');

    const { database, problem } = tryOpenDatabase({ path, machineId, lock });

    expect(database).toBeNull();
    expect(problem).toBeInstanceOf(Error);
  },
);

it('opens the database when nothing is wrong', () => {
  const { database, problem } = tryOpenDatabase({ path, machineId, lock });

  expect(problem).toBeNull();
  database?.close();
});

it.each(['missing', 'empty'])(
  'does not start over when the database is %s but has a backup',
  (state) => {
    createStore();
    open(migrated).close();
    const backup = readFileSync(`${path}.backup`);
    rmSync(path);
    if (state === 'empty') writeFileSync(path, '');

    expect(() => open(migrated)).toThrow(ChatsDatabaseMissing);

    expect(existsSync(path)).toBe(state === 'empty');
    expect(readFileSync(`${path}.backup`)).toEqual(backup);
  },
);

it('restores the chats from a backup as the documentation says', () => {
  createStore();
  open(migrated).close();
  for (const suffix of ['-wal', '-shm'])
    rmSync(`${path}${suffix}`, { force: true });
  copyFileSync(`${path}.backup`, path);

  const database = open(migrated);

  expect(database.prepare('SELECT id FROM deleted_agent').get()?.id).toBe(
    'kept',
  );
  database.close();
});

it('deletes the chats of another machine with everything that belongs to them', () => {
  createStore();
  open(migrated).close();
  for (const suffix of [
    '-wal',
    '-shm',
    '.backup-unfinished',
    '.backup-unfinished-journal',
  ])
    writeFileSync(`${path}${suffix}`, 'rest');
  const settings = join(dirname(path), 'machine.json');
  writeFileSync(settings, '{}');

  deleteDatabase(path, lock);

  expect(readdirSync(dirname(path))).toEqual(['machine.json']);
  openDatabase({ path, machineId: crypto.randomUUID(), lock }).close();
});

it('keeps the files of a linked database next to the real one', () => {
  const real = join(folder, 'disk', 'chats.db');
  mkdirSync(dirname(real));
  mkdirSync(dirname(path));
  symlinkSync(real, path);

  createStore();
  open(migrated).close();
  expect(existsSync(`${real}.backup`)).toBe(true);
  expect(existsSync(`${path}.backup`)).toBe(false);

  rmSync(real);
  expect(() => open(migrated)).toThrow(ChatsDatabaseMissing);

  deleteDatabase(path, lock);
  expect(readdirSync(dirname(real))).toEqual([]);
  expect(readdirSync(dirname(path))).toEqual([]);
});

it('leaves deleted chats out of the backup', () => {
  const database = open();
  addChat(database);
  database.exec('UPDATE chat SET is_deleted = 1');
  database.close();

  open(migrated).close();

  const backup = new DatabaseSync(`${path}.backup`);
  expect(count(backup, 'item')).toBe(0);
  backup.close();
});
