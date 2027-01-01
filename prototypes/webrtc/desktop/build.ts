import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { cp, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';
import { join } from 'node:path';

const ELECTRON_VERSION = '45.8.3';

const platform = process.argv[2] ?? 'win32-x64';
const root = join(import.meta.dirname, '..');
const archive = join(root, 'build', `electron-${platform}.zip`);
const output = join(root, 'build', `murr-webrtc-${platform}`);
const resources = join(output, 'resources');

await mkdir(join(root, 'build'), { recursive: true });
if (!existsSync(archive)) {
  const name = `electron-v${ELECTRON_VERSION}-${platform}.zip`;
  const url = `https://github.com/electron/electron/releases/download/v${ELECTRON_VERSION}/${name}`;
  execFileSync('curl', ['-fL', '-sS', '-o', `${archive}.part`, url]);
  await rename(`${archive}.part`, archive);
}

await rm(output, { recursive: true, force: true });
execFileSync('python3', ['-m', 'zipfile', '-e', archive, output]);
await rm(join(resources, 'default_app.asar'));
await mkdir(join(resources, 'app'));

const strip = async (from: string, to: string) =>
  writeFile(
    join(resources, 'app', to),
    stripTypeScriptTypes(await readFile(join(root, from), 'utf8')),
  );
await strip('desktop/main.ts', 'main.js');
await strip('src/client.ts', 'client.ts');
await cp(join(root, 'src/index.html'), join(resources, 'app/index.html'));
await writeFile(
  join(resources, 'app/package.json'),
  JSON.stringify({ name: 'murr-webrtc', type: 'module', main: 'main.js' }),
);

if (platform.startsWith('win32'))
  await rename(join(output, 'electron.exe'), join(output, 'murr-webrtc.exe'));
console.log(output);
