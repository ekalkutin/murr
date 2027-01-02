import { chmod, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { Executables } from './executables.js';

let home: string;

beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), 'murr-executables-'));
  vi.stubEnv('PATH', '/usr/bin:/bin');
});

afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(home, { recursive: true });
});

const addScript = async (name: string, script: string) => {
  await writeFile(join(home, name), `#!/bin/sh\n${script}\n`);
  await chmod(join(home, name), 0o755);
};

const find = (command: string) =>
  new Executables(async () => home).find(command);

it('finds a program that only the terminal knows about', async () => {
  await addScript('tool', 'echo ok');

  expect((await find('tool'))?.path).toBe(join(home, 'tool'));
  expect(await find('missing')).toBeNull();
});

it('skips what cannot be executed', async () => {
  await mkdir(join(home, 'folder'));
  await writeFile(join(home, 'text'), '');

  expect(await find('folder')).toBeNull();
  expect(await find('text')).toBeNull();
});

it('lets the program use the PATH of the terminal', async () => {
  await addScript('helper', 'echo from helper');
  await addScript('tool', 'helper');

  expect(await (await find('tool'))?.run()).toMatchObject({
    stdout: 'from helper\n',
  });
});

it('hides API keys from the program', async () => {
  vi.stubEnv('ANTHROPIC_API_KEY', 'secret');
  await addScript('tool', 'echo "key:$ANTHROPIC_API_KEY"');

  expect(await (await find('tool'))?.run()).toMatchObject({ stdout: 'key:\n' });
});

it('returns the output of a program that exits with an error', async () => {
  await addScript('tool', 'echo no >&2; exit 1');

  expect(await (await find('tool'))?.run()).toMatchObject({ stderr: 'no\n' });
});
