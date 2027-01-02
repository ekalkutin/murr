import { expect, it, vi } from 'vitest';

import { ChatsErrorCode } from '@murr/contracts/daemon/chats';

import { GitHub } from './github.js';

const source = { owner: 'ann', repo: 'kit', commit: 'a'.repeat(40), path: '' };
const line = (text: string) =>
  `${(text.length + 4).toString(16).padStart(4, '0')}${text}`;
const redirect = (location: string) =>
  new Response(null, { status: 302, headers: { location } });

const create = (...answers: Response[]) => {
  const fetch = vi.fn<typeof globalThis.fetch>();
  for (const answer of answers) fetch.mockResolvedValueOnce(answer);
  return { fetch, github: new GitHub(fetch) };
};

it('reads branches and the commits of tags', async () => {
  const [head, tag, commit] = ['a', 'b', 'c'].map((one) => one.repeat(40));
  const { github, fetch } = create(
    new Response(
      [
        line(`${head} HEAD symref-target:refs/heads/main\n`),
        line(`${head} refs/heads/feat/x\n`),
        line(`${tag} refs/tags/v1 peeled:${commit}\n`),
        line(`${tag} refs/tags/feat/x\n`),
        '0000',
      ].join(''),
    ),
  );

  expect(Object.fromEntries(await github.refsOf(source))).toEqual({
    HEAD: head,
    'feat/x': head,
    v1: commit,
  });
  expect(
    new Headers(fetch.mock.lastCall![1]!.headers).has('authorization'),
  ).toBe(false);
});

it('follows GitHub to its archives and keeps the request', async () => {
  const { github, fetch } = create(
    redirect('https://codeload.github.com/ann/kit/tar.gz/a'),
    new Response('archive'),
  );

  expect(String(await github.archiveOf(source))).toBe('archive');
  expect(fetch.mock.lastCall![0]).toMatch(/^https:\/\/codeload/);
});

it.each([
  'https://evil.com/a',
  'http://github.com/a',
  'https://github.com.evil.com',
  'http://127.0.0.1/a',
])('does not follow to %s', async (location) => {
  const { github, fetch } = create(redirect(location));

  await expect(github.archiveOf(source)).rejects.toMatchObject({
    code: ChatsErrorCode.SkillSourceUnavailable,
  });
  expect(fetch).toHaveBeenCalledTimes(1);
});

it.each([
  [404, ChatsErrorCode.SkillSourceNotFound],
  [401, ChatsErrorCode.SkillSourceNotFound],
  [429, ChatsErrorCode.SkillSourceUnavailable],
  [500, ChatsErrorCode.SkillSourceUnavailable],
])('explains the status %i', async (status, code) => {
  const { github } = create(new Response('', { status }));
  await expect(github.refsOf(source)).rejects.toMatchObject({ code });
});

it('stops a download that does not end', async () => {
  let isCancelled = false;
  const chunk = new Uint8Array(8 * 1024 * 1024);
  const body = new ReadableStream({
    pull: (stream) => stream.enqueue(chunk),
    cancel: () => void (isCancelled = true),
  });
  const { github } = create(new Response(body));

  await expect(github.archiveOf(source)).rejects.toMatchObject({
    code: ChatsErrorCode.SkillSourceTooLarge,
  });
  expect(isCancelled).toBe(true);
});
