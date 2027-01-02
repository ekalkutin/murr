import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  writeFile,
} from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import type { AcpAdapter, NpmPackage } from './acp-adapter.js';
import { AdapterStore } from './adapter-store.js';

const ADAPTER = '@scope/adapter';

let root: string;
let server: Server;
let store: AdapterStore;
const files = new Map<string, Buffer>();
const onRequest = vi.fn<(url?: string) => void>();

beforeEach(async () => {
  onRequest.mockReset();
  files.clear();
  Logger.overrideLogger(false);
  root = await mkdtemp(join(tmpdir(), 'murr-adapters-'));
  server = createServer((request, response) => {
    onRequest(request.url);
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
  server.close();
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

it('replaces the previous version', async () => {
  await store.provide(await publishAdapter('1.0.0'));
  await store.provide(await publishAdapter('1.1.0'));

  expect(await readdir(join(root, 'store', ADAPTER))).toEqual(['1.1.0']);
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

it('tells that the registry does not answer as expected', async () => {
  const adapter = await publishAdapter();
  files.clear();

  await expect(store.provide(adapter)).rejects.toThrow('HTTP 404');
});
