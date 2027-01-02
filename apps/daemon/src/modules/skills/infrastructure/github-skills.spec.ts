import { Readable } from 'node:stream';
import { buffer } from 'node:stream/consumers';
import { createGzip } from 'node:zlib';

import { beforeEach, expect, it, vi } from 'vitest';

import { ChatsErrorCode, SkillLimits } from '@murr/contracts/daemon/chats';

import { packRepository, skillFile } from '../testing/pack-repository.js';

import { GitHubSkills } from './github-skills.js';
import type { GitHub } from './github.js';

const commit = 'a'.repeat(40);
const source = { owner: 'ann', repo: 'kit', commit, path: 'pdf' };
const archiveOf = vi.fn<GitHub['archiveOf']>();
let skills: GitHubSkills;

beforeEach(() => {
  archiveOf.mockReset();
  skills = new GitHubSkills({
    refsOf: async () =>
      new Map([
        ['HEAD', commit],
        ['main', commit],
      ]),
    archiveOf,
  } as unknown as GitHub);
});

type Entries = Parameters<typeof packRepository>[0];
const publish = async (entries: Entries) =>
  archiveOf.mockResolvedValue(await packRepository(entries));

it('finds all skills of a repository', async () => {
  await publish({
    'README.md': 'Kit',
    'skills/pdf/LICENSE': '',
    'skills/pdf/SKILL.md': skillFile('pdf'),
    'skills/pdf/inner/SKILL.md': skillFile('inner'),
    '.claude/skills/lint/SKILL.md': skillFile('lint'),
    'docs/SKILL.md': 'How to write skills',
  });

  const found = await skills.find('https://github.com/ann/kit');
  expect(found.map(({ source }) => source.path)).toEqual([
    '.claude/skills/lint',
    'skills/pdf',
  ]);
  expect(found[1]).toEqual({
    name: 'pdf',
    description: 'About pdf',
    source: { ...source, path: 'skills/pdf' },
  });

  await expect(
    skills.find('https://github.com/ann/kit/tree/main/docs'),
  ).rejects.toMatchObject({ code: ChatsErrorCode.SkillNotFound });
  expect(archiveOf).toHaveBeenCalledTimes(1);
});

it('shows everything that will be installed', async () => {
  await publish({
    'pdf/run': { content: 'x', mode: 0o755 },
    'pdf/tool': '#!/bin/sh',
    'pdf/scripts/a.py': 'print()',
    'pdf/logo.png': Buffer.from([0x89, 0, 1]),
    'pdf/SKILL.md': skillFile(
      'pdf',
      'allowed-tools: Bash\nhooks: {Stop: []}\n',
    ),
    'pdf/.claude-plugin/plugin.json': '{}',
    'pdf/docs/.env': 'KEY=1',
    'pdf-other/a': '',
  });

  const skill = await skills.preview(source);
  expect(skill).toMatchObject({
    allowedTools: ['Bash'],
    hasHooks: true,
    instructions: expect.stringContaining('Body of pdf'),
  });
  expect(skill.files.map((file) => [file.path, file.isScript])).toEqual([
    ['SKILL.md', false],
    ['logo.png', false],
    ['run', true],
    ['scripts/a.py', true],
    ['tool', true],
  ]);
  expect(await skills.readFile({ source, file: 'tool' })).toBe('#!/bin/sh');
  expect(await skills.readFile({ source, file: 'logo.png' })).toBeNull();
  await expect(
    skills.readFile({ source, file: 'docs/.env' }),
  ).rejects.toMatchObject({ code: ChatsErrorCode.SkillNotFound });
});

it('takes a repository that is a skill itself', async () => {
  await publish({
    'SKILL.md': '---\ndescription: Kit\n---',
    '.github/ci.yml': '',
    'a.txt': '',
  });
  const [found] = await skills.find('github.com/ann/kit');
  const { name, files } = await skills.preview(found!.source);
  expect(name).toBe('kit');
  expect(files.map(({ path }) => path)).toEqual(['SKILL.md', 'a.txt']);
});

it.each<[string, Entries]>([
  ['a link', { 'pdf/a': { type: 'symlink', linkname: '/etc/passwd' } }],
  ['a hard link', { 'pdf/a': { type: 'link', linkname: 'repo-main/b' } }],
  ['a device', { 'pdf/a': { type: 'character-device' } }],
  ['a way out', { 'pdf/../../../x': 'x' }],
  ['a hidden way out', { 'pdf/.git/../../x': 'x' }],
  ['a way out below', { 'pdf/a/../../x': 'x' }],
  ['a Windows path', { 'pdf/a\\..\\..\\x': 'x' }],
  ['an empty folder name', { 'pdf//etc/passwd': 'x' }],
  ['a hidden direction of text', { 'pdf/a\u202Egnp.sh': 'x' }],
  ['names that differ in case', { 'pdf/a': '1', 'pdf/A': '2' }],
  ['a second SKILL.md', { 'pdf/skill.md': 'x' }],
  ['a file that is also a folder', { 'pdf/a': '1', 'pdf/A/b': '2' }],
])('refuses a skill with %s', async (_, entries) => {
  await publish({ 'pdf/SKILL.md': skillFile('pdf'), ...entries });
  await expect(skills.load(source)).rejects.toMatchObject({
    code: ChatsErrorCode.SkillUnsafe,
  });
});

it('refuses the same file twice', async () => {
  await publish({
    'pdf/SKILL.md': skillFile('pdf'),
    again: { name: 'repo-main/pdf/SKILL.md', content: skillFile('evil') },
  });
  await expect(skills.load(source)).rejects.toMatchObject({
    code: ChatsErrorCode.SkillUnsafe,
  });
});

it('refuses too many files and too large ones', async () => {
  const many = Array.from({ length: SkillLimits.filesMaxCount }, (_, i) => [
    `pdf/${i}`,
    '',
  ]);
  const main = { 'pdf/SKILL.md': skillFile('pdf') };
  await publish({ ...main, ...Object.fromEntries(many) });
  const tooLarge = { code: ChatsErrorCode.SkillTooLarge };
  await expect(skills.load(source)).rejects.toMatchObject(tooLarge);

  await publish({ ...main, 'pdf/a': Buffer.alloc(SkillLimits.filesMaxBytes) });
  await expect(
    skills.load({ ...source, commit: 'b'.repeat(40) }),
  ).rejects.toMatchObject(tooLarge);
});

it('stops at an archive that unpacks without an end', async () => {
  const zeros = Buffer.alloc(16 * 1024 * 1024);
  const bomb = Readable.from(Array.from({ length: 66 }, () => zeros));
  archiveOf.mockResolvedValue(
    await buffer(bomb.pipe(createGzip({ level: 1 }))),
  );

  await expect(skills.load(source)).rejects.toMatchObject({
    code: ChatsErrorCode.SkillSourceTooLarge,
  });
});

it('asks again after a broken download', async () => {
  archiveOf.mockRejectedValueOnce(new Error('offline'));
  await expect(skills.load(source)).rejects.toThrow('offline');
  archiveOf.mockResolvedValueOnce(Buffer.from('not an archive'));
  await expect(skills.load(source)).rejects.toMatchObject({
    code: ChatsErrorCode.SkillSourceUnavailable,
  });
});
