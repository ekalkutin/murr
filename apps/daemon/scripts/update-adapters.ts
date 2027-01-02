import { writeFile } from 'node:fs/promises';

import {
  resolveAdapter,
  type NpmManifest,
  type ReadManifest,
} from './resolve-adapter.ts';

const REGISTRY_URL = 'https://registry.npmjs.org';
const REQUEST_TIMEOUT_MS = 30_000;
const ADAPTERS_FILE = new URL(
  '../src/modules/runtime/infrastructure/acp/adapters.json',
  import.meta.url,
);

const readManifest: ReadManifest = async (name, version) => {
  const response = await fetch(`${REGISTRY_URL}/${name}/${version}`, {
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!response.ok)
    throw new Error(`HTTP ${response.status} for ${name}@${version}`);

  return (await response.json()) as NpmManifest;
};

const [claudeCode, codex] = await Promise.all([
  resolveAdapter(
    {
      name: '@agentclientprotocol/claude-agent-acp',
      minimumCliVersionField: 'minimumClaudeCodeVersion',
      isBundled: false,
    },
    readManifest,
  ),
  resolveAdapter(
    {
      name: '@agentclientprotocol/codex-acp',
      minimumCliVersionField: 'minimumCodexVersion',
      isBundled: true,
    },
    readManifest,
  ),
]);

await writeFile(
  ADAPTERS_FILE,
  `${JSON.stringify({ claudeCode, codex }, null, 2)}\n`,
);
for (const { package: adapter, minimumCliVersion } of [claudeCode, codex])
  process.stdout.write(
    `${adapter.name} ${adapter.version}, needs CLI ${minimumCliVersion} or newer\n`,
  );
