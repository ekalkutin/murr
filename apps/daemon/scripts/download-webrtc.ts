import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

/**
 * Saves the npm packages with the native part of WebRTC for every platform the
 * daemon is released for: pnpm installs only the one of this computer.
 * Usage: download-webrtc.ts <folder>
 */
const PLATFORMS = ['linux-x64', 'linux-arm64'];
const LOCKFILE = new URL('../../../pnpm-lock.yaml', import.meta.url);
const TIMEOUT_MS = 2 * 60_000;

const [folder] = process.argv.slice(2);
if (!folder) throw new Error('Usage: download-webrtc.ts <folder>');
const lockfile = await readFile(LOCKFILE, 'utf8');

await Promise.all(
  PLATFORMS.map(async (platform) => {
    const name = `${platform}-gnu`;
    const [, version, sha512] =
      lockfile.match(
        new RegExp(
          `'@node-datachannel/${name}@([\\d.]+)':\\s+resolution: \\{integrity: sha512-([^}]+)\\}`,
        ),
      ) ?? [];
    if (!version) throw new Error(`${name} is not in the lockfile`);

    const response = await fetch(
      `https://registry.npmjs.org/@node-datachannel/${name}/-/${name}-${version}.tgz`,
      { signal: AbortSignal.timeout(TIMEOUT_MS) },
    );
    if (!response.ok) throw new Error(`HTTP ${response.status} for ${name}`);
    const archive = Buffer.from(await response.arrayBuffer());
    if (createHash('sha512').update(archive).digest('base64') !== sha512)
      throw new Error(`The checksum of ${name} does not match`);
    await writeFile(join(folder, `${platform}.tgz`), archive);
  }),
);
