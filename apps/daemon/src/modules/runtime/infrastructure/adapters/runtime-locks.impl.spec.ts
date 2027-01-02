import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { chmod, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, expect, it } from 'vitest';

import { RuntimeKind } from '@murr/contracts/server/machines';

import { RuntimeLockFailedException } from '../../application/exceptions/index.js';

import { RuntimeLocksImpl } from './runtime-locks.impl.js';

const { ClaudeCode, Codex } = RuntimeKind;

let folder: string;
let locks: RuntimeLocksImpl;

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'murr-'));
  locks = new RuntimeLocksImpl(join(folder, 'locks'));
});

afterEach(() => rm(folder, { recursive: true, force: true }));

it('updates only after all the work has ended', () => {
  const first = locks.lockForWork(Codex);
  const second = locks.lockForWork(Codex);

  expect(locks.lockForUpdate(Codex)).toBeNull();
  first?.release();
  expect(locks.lockForUpdate(Codex)).toBeNull();
  second?.release();

  locks.lockForUpdate(Codex)!.release();
});

it('does not let anyone work or update during an update', () => {
  const update = locks.lockForUpdate(Codex);

  expect(locks.lockForWork(Codex)).toBeNull();
  expect(locks.lockForUpdate(Codex)).toBeNull();
  update?.release();

  locks.lockForWork(Codex)!.release();
});

it('keeps the runtimes apart', () => {
  const update = locks.lockForUpdate(Codex);

  locks.lockForWork(ClaudeCode)!.release();
  locks.lockForUpdate(ClaudeCode)!.release();
  update?.release();
});

it('notices the work in another process until that process dies', async () => {
  locks.lockForWork(Codex)!.release();
  const script = `
    const { DatabaseSync } = require('node:sqlite');
    const file = new DatabaseSync(${JSON.stringify(join(folder, 'locks', 'codex.lock'))});
    file.exec('BEGIN; SELECT count(*) FROM sqlite_master');
    console.log('working');
    setInterval(() => file.isOpen, 1000);`;
  const worker = spawn(process.execPath, ['-e', script]);
  await once(worker.stdout, 'data');

  expect(locks.lockForUpdate(Codex)).toBeNull();

  worker.kill('SIGKILL');
  await once(worker, 'exit');
  locks.lockForUpdate(Codex)!.release();
});

it.skipIf(process.getuid?.() === 0)(
  'refuses a file it may only read: such a lock would not work',
  async () => {
    const work = locks.lockForWork(Codex);
    await chmod(join(folder, 'locks', 'codex.lock'), 0o444);

    expect(() => locks.lockForUpdate(Codex)).toThrow(
      RuntimeLockFailedException,
    );
    expect(() => locks.lockForWork(Codex)).toThrow('may write to this file');
    work?.release();
  },
);
