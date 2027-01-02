import { once } from 'node:events';
import { chmod, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { RuntimeKind } from '@murr/contracts/server/machines';

import { CliUpdater } from './cli-updater.js';
import { Executables } from './executables.js';

let home: string;
let server: Server;
let installer: { status: number; script: string };

class TestUpdater extends CliUpdater {
  public override readonly kind = RuntimeKind.Codex;
  protected override readonly command = 'murr-test-cli';
  protected override readonly installer = {
    url: `http://localhost:${(server.address() as AddressInfo).port}`,
    shell: 'sh',
    environment: { QUIET: 'true' },
  } as const;
}

const update = () =>
  new TestUpdater(new Executables(async () => home)).update();

const log = () => readFile(join(home, 'log'), 'utf8');

const addCli = async (script: string) => {
  const path = join(home, 'murr-test-cli');
  await writeFile(path, `#!/bin/sh\n${script}\n`);
  await chmod(path, 0o755);
};

beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), 'murr-updater-'));
  vi.stubEnv('TEST_HOME', home);
  server = createServer((_, response) => {
    response.writeHead(installer.status).end(installer.script);
  }).listen(0);
  await once(server, 'listening');
});

afterEach(async () => {
  vi.unstubAllEnvs();
  server.close();
  await rm(home, { recursive: true });
});

it('updates an installed CLI with its own command', async () => {
  await addCli('echo "$@" > "$TEST_HOME/log"');

  await update();

  expect(await log()).toBe('update\n');
});

it('runs the official installer when there is no CLI', async () => {
  installer = {
    status: 200,
    script: 'echo "installed quiet:$QUIET" > "$TEST_HOME/log"',
  };

  await update();

  expect(await log()).toBe('installed quiet:true\n');
});

it('says why it failed', async () => {
  installer = { status: 503, script: '' };
  await expect(update()).rejects.toThrow('503');

  installer = { status: 200, script: 'echo no space left >&2; exit 1' };
  await expect(update()).rejects.toThrow('no space left');

  await addCli('echo needs sudo >&2; exit 1');
  await expect(update()).rejects.toThrow('needs sudo');
});
