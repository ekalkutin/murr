import type {
  AcpAdapter,
  NpmPackage,
} from '../src/modules/runtime/infrastructure/acp/acp-adapter.ts';

const EXACT_VERSION = /^\d+\.\d+\.\d+$/;
const SHA512_PREFIX = 'sha512-';

/** Их требует Claude Agent SDK, но в работе адаптера они не загружаются. */
const UNUSED_PEERS = ['@anthropic-ai/sdk', '@modelcontextprotocol/sdk'];

export type NpmManifest = Readonly<{
  name: string;
  version: string;
  dist: Readonly<{ integrity?: string }>;
  dependencies?: Readonly<Record<string, string>>;
  peerDependencies?: Readonly<Record<string, string>>;
  peerDependenciesMeta?: Readonly<Record<string, { optional?: boolean }>>;
  minimumClaudeCodeVersion?: string;
  minimumCodexVersion?: string;
}>;

export type ReadManifest = (
  name: string,
  version: string,
) => Promise<NpmManifest>;

export type AdapterSource = Readonly<{
  name: string;
  minimumCliVersionField: 'minimumClaudeCodeVersion' | 'minimumCodexVersion';
  /** Зависимости уже собраны в файле адаптера, скачивать их не нужно. */
  isBundled: boolean;
}>;

/** Собирает всё, что нужно последней версии адаптера. Неполный список — ошибка. */
export const resolveAdapter = async (
  { name, minimumCliVersionField, isBundled }: AdapterSource,
  readManifest: ReadManifest,
): Promise<AcpAdapter> => {
  const manifest = await readManifest(name, 'latest');
  const minimumCliVersion = manifest[minimumCliVersionField];
  if (!minimumCliVersion || !EXACT_VERSION.test(minimumCliVersion))
    throw new Error(`${name} has no valid ${minimumCliVersionField}`);

  return {
    minimumCliVersion,
    package: toPackage(manifest),
    dependencies: isBundled
      ? []
      : await resolveDependencies(manifest, readManifest),
  };
};

const resolveDependencies = async (
  adapter: NpmManifest,
  readManifest: ReadManifest,
): Promise<NpmPackage[]> => {
  const resolved = new Map<string, NpmManifest>();
  const queue = [adapter];

  for (const parent of queue)
    for (const [name, version] of Object.entries(parent.dependencies ?? {})) {
      if (!EXACT_VERSION.test(version))
        throw new Error(
          `${parent.name} needs ${name}@${version}, but only exact versions are supported`,
        );

      const existing = resolved.get(name);
      if (existing && existing.version !== version)
        throw new Error(
          `${name} is needed in two versions: ${existing.version} and ${version}`,
        );
      if (existing) continue;

      const manifest = await readManifest(name, version);
      resolved.set(name, manifest);
      queue.push(manifest);
    }

  for (const manifest of queue) checkPeers(manifest, resolved);
  return [...resolved.values()]
    .map(toPackage)
    .toSorted((first, second) => first.name.localeCompare(second.name));
};

const checkPeers = (
  { name, peerDependencies = {}, peerDependenciesMeta = {} }: NpmManifest,
  resolved: ReadonlyMap<string, NpmManifest>,
): void => {
  const missing = Object.keys(peerDependencies).filter(
    (peer) =>
      !resolved.has(peer) &&
      !peerDependenciesMeta[peer]?.optional &&
      !UNUSED_PEERS.includes(peer),
  );
  if (missing.length > 0)
    throw new Error(
      `${name} has new peer dependencies: ${missing.join(', ')}. Check whether the adapter loads them`,
    );
};

const toPackage = ({ name, version, dist }: NpmManifest): NpmPackage => {
  const { integrity } = dist;
  if (!integrity?.startsWith(SHA512_PREFIX))
    throw new Error(`${name}@${version} has no SHA-512 in npm`);

  return { name, version, sha512: integrity.slice(SHA512_PREFIX.length) };
};
