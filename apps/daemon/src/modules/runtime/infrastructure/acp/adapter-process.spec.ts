import { spawn, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { build } from 'rolldown';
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
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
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

const writeAdapter = async (code: string): Promise<string> => {
  const path = join(folder, 'adapter.cjs');
  await writeFile(path, code);
  return path;
};

const start = async (code: string) =>
  new AdapterProcess(await writeAdapter(code), process.env, STOP_TIMEOUT_MS);

const pidFile = (): string => join(folder, 'pid');
/** Номер процесса, который записал адаптер. */
const readPid = (): number => Number(readFileSync(pidFile(), 'utf8'));

/** Адаптер с «CLI», который сам не завершается. Записывает его номер. */
const adapterWithCli = (code: string, cliCode = ''): string => {
  const cli = `${cliCode}; console.log('ready'); setInterval(() => {}, 1000)`;
  return `
    const { spawn } = require('node:child_process');
    const cli = spawn(process.execPath, ['-e', ${JSON.stringify(cli)}]);
    cli.stdout.once('data', () => {
      require('node:fs').writeFileSync(${JSON.stringify(pidFile())}, String(cli.pid));
      ${code}
    });
  `;
};

const startWithCli = async (code: string, cliCode?: string) => {
  const adapter = await start(adapterWithCli(code, cliCode));
  cliPid = await vi.waitFor(
    () => {
      const pid = readPid();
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

  expect((await adapter.stop()).outcome).toBe('exited with code 3');
  expect((await adapter.stop()).outcome).toBe('exited with code 3');
});

it('stops the CLI together with an adapter that hangs', async () => {
  const adapter = await startWithCli('setInterval(() => {}, 1000);');

  expect((await adapter.stop()).outcome).toBe('killed by SIGTERM');
  await vi.waitFor(() => expect(isAlive(cliPid!)).toBe(false));
});

it('stops the CLI that a crashed adapter left', async () => {
  const adapter = await startWithCli('process.exit(1);');

  expect((await adapter.stop()).outcome).toBe('exited with code 1');
  await vi.waitFor(() => expect(isAlive(cliPid!)).toBe(false));
});

it('does not stop an adapter that prints a lot', async () => {
  const adapter = await start(`
    process.stderr.write('y'.repeat(1_000_000), () => process.exit(4));
  `);

  expect((await adapter.stop()).outcome).toBe('exited with code 4');
});

it('does not put the home folder into a start error', async () => {
  const { execPath } = process;
  vi.stubEnv('HOME', folder);
  process.execPath = join(folder, 'node');
  const adapter = new AdapterProcess('adapter.cjs', process.env);
  process.execPath = execPath;

  expect((await adapter.stop()).outcome).toBe(
    'did not start, Error: spawn ~/node ENOENT',
  );
});

it('leaves no guard when the CLI ends by itself after the adapter', async () => {
  const path = await writeAdapter(`
    const { spawn } = require('node:child_process');
    spawn(process.execPath, ['-e', 'setTimeout(() => {}, 300)']);
    require('node:fs').writeFileSync(${JSON.stringify(pidFile())}, String(process.pid));
    process.exit(1);
  `);
  const adapter = new AdapterProcess(path, process.env);
  const pid = await vi.waitFor(() => {
    expect(readPid()).toBeGreaterThan(0);
    return readPid();
  });
  const findGuard = () =>
    spawnSync('pgrep', ['-f', `kill -TERM .* sh ${pid}$`]).stdout.toString();
  expect(findGuard()).not.toBe('');

  expect((await adapter.stop()).outcome).toBe('exited with code 1');
  await vi.waitFor(() => expect(findGuard()).toBe(''));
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

  expect((await adapter.stop()).outcome).toBe('exited with code 1');
});

it.each(['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGKILL'] as const)(
  'does not outlive Murr stopped by %s',
  async (signal) => {
    const murrPath = join(folder, 'murr.mjs');
    const input = join(folder, 'murr.ts');
    await writeFile(
      input,
      `import { AdapterProcess } from ${JSON.stringify(join(import.meta.dirname, 'adapter-process.ts'))};
      new AdapterProcess(process.argv[2], process.env);`,
    );
    await build({
      input,
      platform: 'node',
      output: { file: murrPath, codeSplitting: false },
      logLevel: 'silent',
    });
    const adapterPath = await writeAdapter(
      adapterWithCli('setInterval(() => {}, 1000);'),
    );

    const murr = spawn(process.execPath, [murrPath, adapterPath], {
      detached: true,
      stdio: ['ignore', 'ignore', 'inherit'],
    });
    cliPid = await vi.waitFor(readPid, { timeout: 5_000 });
    expect(isAlive(cliPid)).toBe(true);
    // Как терминал: всей группе сразу.
    process.kill(-murr.pid!, signal);

    await vi.waitFor(() => expect(isAlive(cliPid!)).toBe(false), {
      timeout: 4_000,
    });
  },
);

it('stops the whole tree in Windows, where there are no groups', async () => {
  vi.spyOn(process, 'platform', 'get').mockReturnValue('win32');
  vi.stubEnv('SystemRoot', folder);
  await mkdir(join(folder, 'System32'));
  await writeFile(
    join(folder, 'System32', 'taskkill.exe'),
    `#!/bin/sh
    echo "$@" > "${folder}/log"
    pkill -KILL -P "$2"; kill -KILL "$2"`,
    { mode: 0o755 },
  );
  const adapter = await startWithCli('setInterval(() => {}, 1000);');

  expect((await adapter.stop()).outcome).toBe('killed by SIGKILL');
  expect(await readFile(join(folder, 'log'), 'utf8')).toMatch(
    /^\/pid \d+ \/T \/F\n$/,
  );
  await vi.waitFor(() => expect(isAlive(cliPid!)).toBe(false));
});

it('stops the adapter in Windows even without taskkill', async () => {
  vi.spyOn(process, 'platform', 'get').mockReturnValue('win32');
  vi.stubEnv('SystemRoot', folder);
  const adapter = await start('setInterval(() => {}, 1000);');

  expect((await adapter.stop()).outcome).toBe('killed by SIGKILL');
});
