import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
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
  await first.acquire();

  await expect(second.acquire()).rejects.toThrow(DaemonAlreadyRunning);
});

it('lets the next daemon run after a release', async () => {
  await first.acquire();
  await first.release();

  await second.acquire();
  await second.release();
});

it.skipIf(process.platform === 'win32')(
  'recovers after a daemon that crashed',
  async () => {
    const socketPath = join(directory, 'daemon.sock');
    const crash = `require('node:net').createServer().listen(${JSON.stringify(socketPath)}, () => process.kill(process.pid, 'SIGKILL'))`;
    spawnSync(process.execPath, ['-e', crash]);
    expect(existsSync(socketPath)).toBe(true);

    await first.acquire();
  },
);
