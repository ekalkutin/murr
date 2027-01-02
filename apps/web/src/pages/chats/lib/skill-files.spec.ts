import { expect, it } from 'vitest';

import { sortSkillFiles } from './skill-files';
import { skillSourceTitle, skillSourceUrl } from './skill-source';

it('puts the instructions first and the scripts next', () => {
  const fileOf = (path: string, isScript = false) => ({
    path,
    isScript,
    sizeBytes: 1,
  });
  const files = [
    fileOf('a.md'),
    fileOf('scripts/z.sh', true),
    fileOf('SKILL.md'),
    fileOf('scripts/b.sh', true),
  ];
  expect(sortSkillFiles(files).map(({ path }) => path)).toEqual([
    'SKILL.md',
    'scripts/b.sh',
    'scripts/z.sh',
    'a.md',
  ]);
});

it('leads to the same commit on GitHub whatever the folder is called', () => {
  const source = {
    owner: 'ann',
    repo: 'skills',
    commit: 'a'.repeat(40),
    path: 'my skills/#1',
  };
  expect(skillSourceUrl(source)).toBe(
    `https://github.com/ann/skills/tree/${source.commit}/my%20skills/%231`,
  );
  expect(skillSourceTitle({ ...source, path: '' })).toBe('ann/skills');
});
