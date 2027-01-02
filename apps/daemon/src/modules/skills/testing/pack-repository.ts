import { buffer } from 'node:stream/consumers';
import { gzipSync } from 'node:zlib';

import { pack, type Header } from 'tar-stream';

type Entry = Partial<Header> & Readonly<{ content?: string | Buffer }>;

/** Архив, какой отдаёт GitHub, или такой, какого он никогда не отдал бы. */
export const packRepository = async (
  entries: Record<string, string | Buffer | Entry>,
): Promise<Buffer> => {
  const tar = pack();
  tar.entry({ name: 'repo-main/', type: 'directory' });
  for (const [path, entry] of Object.entries(entries)) {
    const { content, ...header } =
      typeof entry === 'string' || Buffer.isBuffer(entry)
        ? { content: entry }
        : entry;
    tar.entry({ name: `repo-main/${path}`, ...header }, content ?? '');
  }
  tar.finalize();
  return gzipSync(await buffer(tar));
};

export const skillFile = (name: string, fields = ''): string =>
  `---\nname: ${name}\ndescription: About ${name}\n${fields}---\nBody of ${name}\n`;
