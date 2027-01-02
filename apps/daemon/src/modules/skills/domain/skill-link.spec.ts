import { expect, it } from 'vitest';

import { ChatsErrorCode } from '@murr/contracts/daemon/chats';

import { parseSkillLink, resolveSkillLink } from './skill-link.js';

const main = 'a'.repeat(40);
const release = 'b'.repeat(40);
const refs = new Map([
  ['HEAD', main],
  ['main', main],
  ['release/v2', release],
  ['release', main],
]);
const resolve = (link: string) => resolveSkillLink(parseSkillLink(link), refs);

it.each([
  ['https://github.com/ann/kit', main, ''],
  ['github.com/ann/kit/', main, ''],
  ['https://www.github.com/ann/kit.git?tab=readme#top', main, ''],
  ['https://github.com/ann/kit/tree/main', main, ''],
  [
    'https://github.com/ann/kit/tree/main/skills/my%20pdf',
    main,
    'skills/my pdf',
  ],
  ['https://github.com/ann/kit/tree/release/v2/pdf', release, 'pdf'],
  ['https://github.com/ann/kit/blob/main/pdf/SKILL.md', main, 'pdf'],
  ['https://github.com/ann/kit/blob/main/SKILL.md', main, ''],
])('understands %s', (link, commit, path) => {
  expect(resolve(link)).toEqual({ owner: 'ann', repo: 'kit', commit, path });
});

it.each([
  '',
  'https://gitlab.com/ann/kit',
  'https://github.com.evil.com/ann/kit',
  'https://evil.com/github.com/ann/kit',
  'https://github.com@evil.com/ann/kit',
  'file:///github.com/ann/kit',
  'https://github.com/ann',
  'https://github.com/ann/..%2Fkit',
  'https://github.com/ann/kit/issues/1',
  'https://github.com/ann/kit/blob/main/README.md',
  'https://github.com/ann/kit/tree/main/..%2F..%2Fetc',
  'https://github.com/ann/kit/tree/main/%E0%A4%A',
  `https://github.com/ann/kit/tree/${'c'.repeat(40)}/pdf`,
  'https://github.com/ann/kit/tree/cccccccc',
])('refuses %s', (link) => {
  expect(() => resolve(link)).toThrow(ChatsErrorCode.SkillLinkInvalid);
});

it('tells that there is no such branch', () => {
  expect(() => resolve('https://github.com/ann/kit/tree/next')).toThrow(
    ChatsErrorCode.SkillSourceNotFound,
  );
});
