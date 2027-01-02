import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { chmod, mkdir, mkdtemp, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, expect, it } from 'vitest';

import {
  DaemonAlreadyRunning,
  DaemonLockFailed,
} from '../../application/exceptions/index.js';

import { DaemonLockImpl } from './daemon-lock.impl.js';

let directory: string;
let path: string;
let first: DaemonLockImpl;
let second: DaemonLockImpl;

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'murr-'));
  path = join(directory, 'daemon.lock');
  first = new DaemonLockImpl(directory);
  second = new DaemonLockImpl(directory);
});

afterEach(async () => {
  await first.release();
  await rm(directory, { recursive: true, force: true });
});

it('lets only one daemon run', async () => {
  expect(first.isAcquired).toBe(false);
  await first.acquire();
  expect(first.isAcquired).toBe(true);

  await expect(second.acquire()).rejects.toThrow(DaemonAlreadyRunning);
});

it('lets the next daemon run after a release', async () => {
  await first.acquire();
  await first.release();
  expect(first.isAcquired).toBe(false);

  await second.acquire();
  await second.release();
});

/** Захватывает блокировку в другом процессе и держит её, пока тот жив. */
const holdElsewhere = async () => {
  const script = `
    const { DatabaseSync } = require('node:sqlite');
    const file = new DatabaseSync(${JSON.stringify(path)});
    file.exec('BEGIN EXCLUSIVE');
    console.log('held');
    setInterval(() => file.isOpen, 1000);`;
  const holder = spawn(process.execPath, ['-e', script]);
  await once(holder.stdout, 'data');
  return holder;
};

it('recovers after a daemon that crashed', async () => {
  const holder = await holdElsewhere();
  await expect(first.acquire()).rejects.toThrow(DaemonAlreadyRunning);

  holder.kill('SIGKILL');
  await once(holder, 'exit');

  await first.acquire();
});

it('fills the file only once, so the next start needs no disk space', async () => {
  await first.acquire();
  await first.release();
  const filled = await stat(path);
  expect(filled.size).toBeGreaterThan(0);

  await first.acquire();
  await first.release();

  expect((await stat(path)).mtimeMs).toBe(filled.mtimeMs);
});

const breakings: [string, () => Promise<unknown>][] = [
  ['a folder', () => mkdir(path)],
  ['not a lock', () => writeFile(path, 'garbage '.repeat(1000))],
  ['in a missing folder', () => rm(directory, { recursive: true })],
];

it.each(breakings)(
  'explains what is wrong when it is %s',
  async (_, damage) => {
    await damage();

    const error = await first.acquire().catch((reason: unknown) => reason);

    expect(error).toBeInstanceOf(DaemonLockFailed);
    expect(String(error)).toContain(path);
    expect(first.isAcquired).toBe(false);
  },
);

// Для root нет файлов только для чтения.
it.skipIf(process.getuid?.() === 0)(
  'does not run with a lock file it cannot write to',
  async () => {
    await first.acquire();
    await first.release();
    await chmod(path, 0o444);

    await expect(first.acquire()).rejects.toThrow(DaemonLockFailed);
    expect(first.isAcquired).toBe(false);
  },
);
