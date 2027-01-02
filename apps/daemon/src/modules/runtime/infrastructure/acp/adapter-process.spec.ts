import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { AdapterProcess } from './adapter-process.js';

const STOP_TIMEOUT_MS = 200;

let folder: string;
let cliPid: number | undefined;

beforeEach(async () => {
  cliPid = undefined;
  folder = await mkdtemp(join(tmpdir(), 'murr-adapter-'));
});

afterEach(async () => {
  if (cliPid && isAlive(cliPid)) process.kill(cliPid, 'SIGKILL');
  await rm(folder, { recursive: true });
});

const isAlive = (pid: number): boolean => {
  try {
    return process.kill(pid, 0);
  } catch {
    return false;
  }
};

const start = async (code: string) => {
  const path = join(folder, 'adapter.cjs');
  await writeFile(path, code);
  return new AdapterProcess(path, process.env, STOP_TIMEOUT_MS);
};

/** Запускает «CLI», который сам не завершается, и сообщает его номер. */
const startWithCli = async (code: string, cliCode = '') => {
  const cli = `${cliCode}; console.log('ready'); setInterval(() => {}, 1000)`;
  const adapter = await start(`
    const { spawn } = require('node:child_process');
    const cli = spawn(process.execPath, ['-e', ${JSON.stringify(cli)}]);
    cli.stdout.once('data', () => {
      process.stderr.write(String(cli.pid));
      ${code}
    });
  `);
  cliPid = await vi.waitFor(
    () => {
      const pid = Number(adapter.lastOutput());
      expect(pid).toBeGreaterThan(0);
      return pid;
    },
    { timeout: 5_000 },
  );
  return adapter;
};

it('lets the adapter finish by itself', async () => {
  const adapter = await start(
    `process.stdin.resume().on('end', () => process.exit(3))`,
  );

  expect(await adapter.stop()).toBe('exited with code 3');
  expect(await adapter.stop()).toBe('exited with code 3');
});

it('stops the CLI together with an adapter that hangs', async () => {
  const adapter = await startWithCli('setInterval(() => {}, 1000);');

  expect(await adapter.stop()).toBe('killed by SIGTERM');
  await vi.waitFor(() => expect(isAlive(cliPid!)).toBe(false));
});

it('stops the CLI that a crashed adapter left', async () => {
  const adapter = await startWithCli('process.exit(1);');

  expect(await adapter.stop()).toBe('exited with code 1');
  await vi.waitFor(() => expect(isAlive(cliPid!)).toBe(false));
});

it('kills the CLI that ignores the request to stop', async () => {
  const adapter = await startWithCli(
    'setInterval(() => {}, 1000);',
    `process.on('SIGTERM', () => {})`,
  );

  await adapter.stop();
  await vi.waitFor(() => expect(isAlive(cliPid!)).toBe(false));
});

it('tells that the adapter did not start', async () => {
  const adapter = new AdapterProcess(join(folder, 'adapter.cjs'), {});

  expect(await adapter.stop()).toBe('exited with code 1');
});
