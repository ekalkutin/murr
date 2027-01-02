import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  mkdir,
  mkdtemp,
  open,
  readdir,
  readFile,
  rm,
  utimes,
  writeFile,
  type FileHandle,
} from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';

import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import type { AcpAdapter, NpmPackage } from './acp-adapter.js';
import { AdapterStore } from './adapter-store.js';

const ADAPTER = '@scope/adapter';

let root: string;
let server: Server;
let store: AdapterStore;
const files = new Map<string, Buffer>();
const onRequest = vi.fn<(url?: string) => void | Promise<void>>();

beforeEach(async () => {
  onRequest.mockReset();
  files.clear();
  Logger.overrideLogger(false);
  root = await mkdtemp(join(tmpdir(), 'murr-adapters-'));
  server = createServer(async (request, response) => {
    await onRequest(request.url);
    const file = files.get(request.url ?? '');
    response.writeHead(file ? 200 : 404).end(file);
  });
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', resolve);
  });
  const { port } = server.address() as AddressInfo;
  store = new AdapterStore(join(root, 'store'), `http://127.0.0.1:${port}`);
});

afterEach(async () => {
  vi.unstubAllEnvs();
  server.close();
  server.closeAllConnections();
  await rm(root, { recursive: true });
});

const publish = async (
  name: string,
  version = '1.0.0',
): Promise<NpmPackage> => {
  const source = join(root, 'source');
  await mkdir(join(source, 'package', 'dist'), { recursive: true });
  await writeFile(
    join(source, 'package', 'dist', 'index.js'),
    `${name} ${version}`,
  );
  const archive = execFileSync('tar', ['-cz', '-C', source, 'package']);
  files.set(`/${name}/-/${name.split('/').at(-1)}-${version}.tgz`, archive);

  return {
    name,
    version,
    sha512: createHash('sha512').update(archive).digest('base64'),
  };
};

const publishAdapter = async (version?: string): Promise<AcpAdapter> => ({
  minimumCliVersion: '1.0.0',
  package: await publish(ADAPTER, version),
  dependencies: [await publish('helper')],
});

it('downloads an adapter with its dependencies only once', async () => {
  const adapter = await publishAdapter();
  const [path, samePath] = await Promise.all([
    store.provide(adapter),
    store.provide(adapter),
  ]);
  await store.provide(adapter);

  expect(samePath).toBe(path);
  expect(await readFile(path, 'utf8')).toBe(`${ADAPTER} 1.0.0`);
  expect(
    await readFile(join(path, '../../../../helper/dist/index.js'), 'utf8'),
  ).toBe('helper 1.0.0');
  expect(onRequest).toHaveBeenCalledTimes(2);
});

it('removes only the versions that nobody has used for long', async () => {
  const folder = join(root, 'store', ADAPTER);
  await store.provide(await publishAdapter('1.0.0'));
  const used = await publishAdapter('1.1.0');
  await store.provide(used);
  const longAgo = new Date('2020-01-01');
  await utimes(join(folder, '1.0.0'), longAgo, longAgo);
  await utimes(join(folder, '1.1.0'), longAgo, longAgo);

  await store.provide(used);
  await store.provide(await publishAdapter('1.2.0'));

  expect((await readdir(folder)).sort()).toEqual(['1.1.0', '1.2.0']);
});

it('does not keep an adapter that may not have reached the disk', async () => {
  const handle = await open(root);
  const sync = vi
    .spyOn(Object.getPrototypeOf(handle) as FileHandle, 'sync')
    .mockRejectedValueOnce(new Error('disk failure'));
  await handle.close();
  const adapter = await publishAdapter();

  await expect(store.provide(adapter)).rejects.toThrow('disk failure');
  expect(await readdir(join(root, 'store', ADAPTER))).toEqual([]);

  expect(await store.provide(adapter)).toContain('1.0.0');
  sync.mockRestore();
});

it('refuses a changed package and can try again', async () => {
  const adapter = await publishAdapter();
  const changed = {
    ...adapter,
    dependencies: adapter.dependencies.map((item) => ({
      ...item,
      sha512: 'another',
    })),
  };

  await expect(store.provide(changed)).rejects.toThrow('checksum of helper');
  expect(await readdir(join(root, 'store', ADAPTER))).toEqual([]);

  expect(await store.provide(adapter)).toContain('1.0.0');
});

it('leaves nothing when one package fails before the others', async () => {
  const adapter = await publishAdapter();
  files.delete('/helper/-/helper-1.0.0.tgz');
  onRequest.mockImplementation(async (url) => {
    if (url?.includes(ADAPTER)) await wait(100);
  });

  await expect(store.provide(adapter)).rejects.toThrow('HTTP 404 for helper');
  await wait(300);

  expect(await readdir(join(root, 'store', ADAPTER))).toEqual([]);
});

it('does not wait for the other packages after a failure', async () => {
  const adapter = await publishAdapter();
  files.delete('/helper/-/helper-1.0.0.tgz');
  onRequest.mockImplementation(async (url) => {
    if (url?.includes(ADAPTER)) await new Promise(() => {});
  });

  await expect(store.provide(adapter)).rejects.toThrow('HTTP 404 for helper');
  expect(await readdir(join(root, 'store', ADAPTER))).toEqual([]);
});

it('hides secrets in the output of tar', async () => {
  const adapter = await publishAdapter();
  await writeFile(
    join(root, 'tar'),
    '#!/bin/sh\necho "token=abcdef123456 in $HOME: no space left" >&2; exit 1',
    { mode: 0o755 },
  );
  vi.stubEnv('PATH', `${root}:${process.env.PATH}`);
  vi.stubEnv('HOME', root);

  await expect(store.provide(adapter)).rejects.toThrow(
    'tar failed. token=[hidden] in ~: no space left',
  );
});

it('tells that the registry does not answer as expected', async () => {
  const adapter = await publishAdapter();
  files.clear();

  await expect(store.provide(adapter)).rejects.toThrow('HTTP 404');
});
