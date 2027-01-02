import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, expect, it } from 'vitest';

import { ChatsErrorCode, SkillLimits } from '@murr/contracts/daemon/chats';

import type { SkillPackage } from '../domain/skill-package.js';

import { SkillsFolder } from './skills-folder.js';

const COPIES = ['.claude/skills', '.agents/skills'];
let agentFolder: string;
let skills: SkillsFolder;
const at = (...path: string[]) => join(agentFolder, ...path);

beforeEach(() => {
  agentFolder = mkdtempSync(join(tmpdir(), 'murr-agent-'));
  skills = new SkillsFolder(agentFolder);
});
afterEach(() => rmSync(agentFolder, { recursive: true, force: true }));

const file = (path: string, text: string, isExecutable = false) => ({
  path,
  content: Buffer.from(text),
  sizeBytes: text.length,
  isFile: true,
  isExecutable,
});
const skillOf = (name: string, commit = 'a'): SkillPackage => ({
  name,
  description: `About ${name}`,
  allowedTools: ['Bash'],
  hasHooks: false,
  source: { owner: 'ann', repo: 'kit', commit: commit.repeat(40), path: name },
  instructions: '',
  files: [file('SKILL.md', name), file('scripts/run.sh', 'echo', true)],
});

it('gives the skill to both runtimes and takes it back', async () => {
  const empty = skills.version();
  const installed = await skills.install(skillOf('pdf'));

  expect(skills.list()).toEqual([installed]);
  expect(skills.version()).not.toBe(empty);
  for (const copy of COPIES) {
    expect(readFileSync(at(copy, 'pdf/SKILL.md'), 'utf8')).toBe('pdf');
    expect(statSync(at(copy, 'pdf/scripts/run.sh')).mode & 0o111).toBe(0o111);
    expect(statSync(at(copy, 'pdf/SKILL.md')).mode & 0o111).toBe(0);
  }

  await skills.remove('pdf');
  await skills.remove('pdf');

  expect(skills.version()).toBe(empty);
  for (const copy of COPIES) expect(readdirSync(at(copy))).toEqual([]);
  expect(existsSync(at('.murr'))).toBe(false);
});

it('takes the same skill twice, but not another with its name', async () => {
  const installed = await skills.install(skillOf('pdf'));

  expect(await skills.install(skillOf('pdf'))).toEqual(installed);
  await expect(skills.install(skillOf('pdf', 'b'))).rejects.toMatchObject({
    code: ChatsErrorCode.SkillNameTaken,
  });
});

it('leaves alone what the agent has made itself', async () => {
  mkdirSync(at('.agents/skills/own'), { recursive: true });
  writeFileSync(at('.agents/skills/own/SKILL.md'), 'own');

  expect(skills.list()).toEqual([]);
  await skills.remove('own');
  await expect(skills.install(skillOf('own'))).rejects.toMatchObject({
    code: ChatsErrorCode.SkillNameTaken,
  });
  expect(readFileSync(at('.agents/skills/own/SKILL.md'), 'utf8')).toBe('own');
  expect(existsSync(at('.claude/skills/own'))).toBe(false);
});

it('shows and finishes an installation that was interrupted', async () => {
  const installed = await skills.install(skillOf('pdf'));
  rmSync(at('.agents/skills/pdf'), { recursive: true });
  mkdirSync(at('.murr/0'), { recursive: true });

  expect(skills.list()).toEqual([installed]);
  await skills.install(skillOf('pdf'));
  expect(existsSync(at('.agents/skills/pdf/SKILL.md'))).toBe(true);
});

it('leaves nothing behind when it fails halfway', async () => {
  writeFileSync(at('.agents'), 'a file');
  await expect(skills.install(skillOf('pdf'))).rejects.toThrow();
  expect(existsSync(at('.claude/skills/pdf'))).toBe(false);
});

it.each(['.claude', '.claude/skills', '.agents/skills'])(
  'does not go through a link in place of %s',
  async (path) => {
    const outside = mkdtempSync(join(tmpdir(), 'murr-outside-'));
    mkdirSync(join(outside, 'skills'));
    mkdirSync(at(path, '..'), { recursive: true });
    symlinkSync(outside, at(path));

    const unreadable = { code: ChatsErrorCode.SkillsUnreadable };
    await expect(skills.install(skillOf('pdf'))).rejects.toMatchObject(
      unreadable,
    );
    await expect(skills.remove('pdf')).rejects.toMatchObject(unreadable);
    expect(readdirSync(outside)).toEqual(['skills']);
    rmSync(outside, { recursive: true });
  },
);

it('does not take one skill too many', async () => {
  for (let index = 0; index < SkillLimits.skillsPerAgentMaxCount; index++)
    await skills.install(skillOf(`skill-${index}`));
  await expect(skills.install(skillOf('pdf'))).rejects.toMatchObject({
    code: ChatsErrorCode.SkillsFull,
  });
});
