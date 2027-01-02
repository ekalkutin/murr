import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { outputForLog } from './program-output.js';

beforeEach(() => vi.stubEnv('HOME', '/home/ann'));
afterEach(() => vi.unstubAllEnvs());

it.each([
  'OPENAI_API_KEY=abcdef123456',
  '{"access_token":"abcdef123456","expires":1}',
  String.raw`{\"refreshToken\":\"abcdef123456\"}`,
  'password: abcdef123456',
  'Authorization: Basic abcdef123456',
  'Cookie: theme=dark; session=abcdef123456',
  'sent with bearer abcdef123456',
  'key sk-ant-abcdef123456',
  'remote ghp_abcdef123456',
  'GET https://ann:abcdef123456@example.com/',
  'open http://localhost:1455/callback?code=abcdef123456&x=1',
  'eyJabcdef123456.eyJabcdef123456.abcdef123456',
  '-----BEGIN PRIVATE KEY-----\nabcdef123456\n-----END PRIVATE KEY-----',
])('hides a secret in %s', (output) => {
  const result = outputForLog(output);

  expect(result).toContain('[hidden]');
  expect(result).not.toContain('abcdef123456');
});

it('hides the home folder of the user only', () => {
  expect(outputForLog('ENOENT /home/ann/.codex, /home/anna/x, /home/ann')).toBe(
    'ENOENT ~/.codex, /home/anna/x, ~',
  );
});

it('keeps the reason of a failure readable', () => {
  const output = `TypeError: Unexpected token } in JSON at position 4
    at parse (/opt/adapter/index.js:12:5)
npm error code EACCES: permission denied, mkdir '/usr/lib/node_modules'`;

  expect(outputForLog(`\u001B[31m${output}\u001B[39m\n`)).toBe(output);
});

it('keeps the end of a long output without long lines', () => {
  const result = outputForLog(
    `${'old line\n'.repeat(500)}{"prompt":"${'x'.repeat(5_000)}"}\nthe reason`,
  );

  expect(result.length).toBeLessThanOrEqual(2_000);
  expect(result).toMatch(/x…\nthe reason$/);
});

it('does not show a half of a secret at the cut', () => {
  const secret = `sk-${'s'.repeat(40)}`;

  expect(outputForLog(`${secret}\n${'y\n'.repeat(985)}`)).not.toContain('sss');
});
