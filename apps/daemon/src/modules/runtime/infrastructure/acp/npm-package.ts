import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { mkdir } from 'node:fs/promises';
import { text } from 'node:stream/consumers';
import { pipeline } from 'node:stream/promises';

import { outputForLog } from '../../../../shared/program-output.js';

import type { NpmPackage } from './acp-adapter.js';

const DOWNLOAD_TIMEOUT_MS = 5 * 60_000;

/** Скачивает пакет и распаковывает его, npm для этого не нужен. */
export const downloadPackage = async (
  { name, version, sha512 }: NpmPackage,
  registryUrl: string,
  folder: string,
  signal: AbortSignal,
): Promise<void> => {
  const fileName = `${name.split('/').at(-1)}-${version}.tgz`;
  const response = await fetch(`${registryUrl}/${name}/-/${fileName}`, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS)]),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status} for ${name}`);

  const archive = Buffer.from(await response.arrayBuffer());
  if (createHash('sha512').update(archive).digest('base64') !== sha512)
    throw new Error(`the checksum of ${name} does not match`);

  await unpack(archive, folder);
};

const unpack = async (archive: Buffer, folder: string): Promise<void> => {
  await mkdir(folder, { recursive: true });
  // В архивах npm всё лежит в одной папке верхнего уровня.
  const tar = spawn('tar', ['-xz', '--strip-components=1', '-C', folder], {
    stdio: ['pipe', 'ignore', 'pipe'],
  });
  const [[exitCode], errors] = await Promise.all([
    once(tar, 'close'),
    text(tar.stderr),
    // Если tar не дочитал архив, причину он написал в stderr.
    pipeline([archive], tar.stdin).catch(() => {}),
  ]);
  if (exitCode !== 0)
    throw new Error(`tar failed. ${outputForLog(errors)}`.trim());
};
