import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, expect, it } from 'vitest';

import { DaemonAlreadyRunning } from '../../application/exceptions/index.js';

import { DaemonLockImpl } from './daemon-lock.impl.js';

let directory: string;
let first: DaemonLockImpl;
let second: DaemonLockImpl;

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'murr-'));
  first = new DaemonLockImpl(directory);
  second = new DaemonLockImpl(directory);
});

afterEach(async () => {
  await first.release();
  await rm(directory, { recursive: true });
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
    const file = new DatabaseSync(${JSON.stringify(join(directory, 'daemon.lock'))});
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
