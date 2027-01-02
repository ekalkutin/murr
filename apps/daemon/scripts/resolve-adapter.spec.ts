import { expect, it } from 'vitest';

import {
  resolveAdapter,
  type AdapterSource,
  type NpmManifest,
} from './resolve-adapter.ts';

const SOURCE: AdapterSource = {
  name: 'adapter',
  minimumCliVersionField: 'minimumClaudeCodeVersion',
  isBundled: false,
};

type Fields = Partial<Omit<NpmManifest, 'name'>>;

const resolve = (
  packages: Record<string, Fields>,
  source: Partial<AdapterSource> = {},
) =>
  resolveAdapter({ ...SOURCE, ...source }, async (name, version) => ({
    name,
    version: version === 'latest' ? '2.0.0' : version,
    dist: { integrity: `sha512-${name}` },
    ...(name === SOURCE.name && { minimumClaudeCodeVersion: '1.2.3' }),
    ...packages[name],
  }));

it('collects nested dependencies of the latest version', async () => {
  const adapter = await resolve({
    adapter: { dependencies: { sdk: '1.0.0', zod: '4.0.0' } },
    sdk: { dependencies: { diff: '9.0.0', zod: '4.0.0' } },
  });

  expect(adapter).toEqual({
    minimumCliVersion: '1.2.3',
    package: { name: 'adapter', version: '2.0.0', sha512: 'adapter' },
    dependencies: [
      { name: 'diff', version: '9.0.0', sha512: 'diff' },
      { name: 'sdk', version: '1.0.0', sha512: 'sdk' },
      { name: 'zod', version: '4.0.0', sha512: 'zod' },
    ],
  });
});

it('skips the dependencies of a bundled adapter', async () => {
  const adapter = await resolve(
    { adapter: { dependencies: { open: '^11.0.0' } } },
    { isBundled: true },
  );

  expect(adapter.dependencies).toEqual([]);
});

it.each<[string, Record<string, Fields>]>([
  ['only exact versions', { adapter: { dependencies: { sdk: '^1.0.0' } } }],
  [
    'two versions',
    {
      adapter: { dependencies: { sdk: '1.0.0', zod: '4.0.0' } },
      sdk: { dependencies: { zod: '3.0.0' } },
    },
  ],
  [
    'new peer dependencies: react',
    {
      adapter: { dependencies: { sdk: '1.0.0' } },
      sdk: { peerDependencies: { react: '^19.0.0' } },
    },
  ],
  ['no SHA-512', { adapter: { dist: { integrity: 'sha1-old' } } }],
  [
    'no valid minimumClaudeCodeVersion',
    { adapter: { minimumClaudeCodeVersion: undefined } },
  ],
])('fails with "%s"', async (message, packages) => {
  await expect(resolve(packages)).rejects.toThrow(message);
});
