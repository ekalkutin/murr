import { expect, it } from 'vitest';

import { readSkillManifest } from './skill-manifest.js';

const read = (fields: string) =>
  readSkillManifest(`---\n${fields}\n---\nBody`, 'Folder');

it('reads what the user has to know', () => {
  expect(
    read(
      'name: pdf\ndescription: Reads PDF\nallowed-tools: Read, Bash(git add:*) Write\nhooks:\n  Stop: []',
    ),
  ).toEqual({
    name: 'pdf',
    description: 'Reads PDF',
    allowedTools: ['Read', 'Bash(git add:*)', 'Write'],
    hasHooks: true,
  });
  expect(
    read('description: a\nallowed-tools:\n  - Bash(rm:*)\n  - Read'),
  ).toMatchObject({ allowedTools: ['Bash(rm:*)', 'Read'], hasHooks: false });
});

it('does not let the permissions hide', () => {
  expect(
    read('description: a\n<<:\n  hooks: {Stop: []}\n  allowed-tools: Bash'),
  ).toMatchObject({ allowedTools: ['Bash'], hasHooks: true });
});

it('takes the name of the folder if there is no usable one', () => {
  expect(read('description: a')?.name).toBe('folder');
  expect(read('name: ../../x\ndescription: a')?.name).toBe('folder');
});

it.each([
  'name: pdf',
  'name: pdf\ndescription: ""',
  'description: a: b: c',
  'description: a\ndescription: b',
  '- a',
])('does not take %j for a skill', (fields) => {
  expect(read(fields)).toBeNull();
});

it('needs the fields at the very beginning', () => {
  expect(
    readSkillManifest('# Title\n---\ndescription: a\n---', 'a'),
  ).toBeNull();
});
