import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { Executable } from './executable.js';

const TIMEOUT_MS = 300;
const STUBBORN = `trap '' TERM
sh -c 'trap "" TERM; echo $$ > "$0.pid"; while :; do sleep 0.1; done' "$0" &
while [ ! -s "$0.pid" ]; do sleep 0.01; done
while :; do sleep 0.1; done`;

let folder: string;

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'murr-executable-'));
});

afterEach(() => rm(folder, { recursive: true }));

const create = async (script: string) => {
  const path = join(folder, 'cli');
  await writeFile(path, `#!/bin/sh\n${script}\n`, { mode: 0o755 });
  return new Executable(path, process.env.PATH!, TIMEOUT_MS);
};

const readChildPid = () =>
  vi.waitFor(async () => {
    const pid = Number(await readFile(join(folder, 'cli.pid'), 'utf8'));
    expect(pid).toBeGreaterThan(0);
    return pid;
  });

const expectStopped = (pid: number) =>
  vi.waitFor(() => expect(() => process.kill(pid, 0)).toThrow('ESRCH'));

it('kills a program that ignores the request to stop, with its children', async () => {
  const cli = await create(STUBBORN);

  await expect(cli.run()).rejects.toThrow('did not finish in 0.3 s');
  await expectStopped(await readChildPid());
});

it('stops the work on request', async () => {
  const cli = await create(STUBBORN);
  const stop = new AbortController();

  const work = cli.complete(['update'], { signal: stop.signal });
  const pid = await readChildPid();
  stop.abort(new Error('Murr is stopping'));

  await expect(work).rejects.toThrow('Murr is stopping');
  await expectStopped(pid);
});

it('does not put secrets and the home folder into the error', async () => {
  vi.stubEnv('HOME', folder);
  const cli = await create(
    'echo "token=abcdef123456 in $0: no space left" >&2; exit 1',
  );

  await expect(cli.complete(['update'])).rejects.toThrow(
    /^~\/cli update exited with code 1\. token=\[hidden\] in ~\/cli: no space left$/,
  );
  vi.unstubAllEnvs();
});

it('does not put the home folder into errors about the process', async () => {
  vi.stubEnv('HOME', folder);
  const slow = await create('sleep 5');
  const missing = new Executable(join(folder, 'missing'), process.env.PATH!);

  await expect(slow.run()).rejects.toThrow(/^~\/cli did not finish in 0\.3 s$/);
  await expect(missing.run()).rejects.toThrow(/^spawn ~\/missing ENOENT$/);
  vi.unstubAllEnvs();
});

it('does not wait for what the program left in the background', async () => {
  const cli = await create('echo done; sleep 3 &');
  const startedAt = Date.now();

  expect(await cli.run()).toMatchObject({ stdout: 'done\n' });
  await cli.complete(['update']);

  expect(Date.now() - startedAt).toBeLessThan(2_000);
});

it('does not tell a program where the socket with the chats is', async () => {
  vi.stubEnv('MURR_CHATS_SOCKET', '1');
  const cli = await create('echo "[$MURR_CHATS_SOCKET]"');

  expect((await cli.run()).stdout.trim()).toBe('[]');
  vi.unstubAllEnvs();
});
