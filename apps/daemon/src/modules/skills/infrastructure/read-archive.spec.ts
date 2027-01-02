import { gzipSync } from 'node:zlib';

import { expect, it } from 'vitest';

import { ChatsErrorCode } from '@murr/contracts/daemon/chats';

import { readArchive } from './read-archive.js';

const MEGABYTE = 1024 * 1024;

it('stops at an archive that unpacks into too much', async () => {
  const bomb = gzipSync(Buffer.alloc(2 * MEGABYTE));
  const isWanted = () => true;

  await expect(readArchive(bomb, isWanted, MEGABYTE)).rejects.toMatchObject({
    code: ChatsErrorCode.SkillSourceTooLarge,
  });
  await expect(readArchive(bomb, isWanted)).resolves.toEqual([]);
});
