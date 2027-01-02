import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import {
  hideQuoted,
  OUTPUT_SEARCH_LENGTH,
  outputForLog,
} from './program-output.js';

const SECRET = 'abcdef123456';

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
  `[ 'authorization', 'Basic ${SECRET}' ]`,
  `[ 'x-api-key', '${SECRET}' ]`,
  `authorization:\n  Basic ${SECRET}`,
  `{"code":"${SECRET}","code_verifier":"${SECRET}"}`,
  `murr --token ${SECRET}`,
  `codex --api-key "${SECRET}"`,
  `GITHUB_PAT=${SECRET}`,
  `PRIVATE_KEY=${SECRET}`,
  `DB_PASS=${SECRET}`,
  `//registry.example.com/:_auth=${SECRET}`,
  `https://s3.example.com/x?X-Amz-Signature=${SECRET}`,
  `https://example.com/?auth=${SECRET}`,
  `"tokens": ["first", "${SECRET}"]`,
  `{"tokens":{"access":"${SECRET}"}}`,
  `{"name":"x-api-key","value":"${SECRET}"}`,
  `{"name":"API_TOKEN","value":"${SECRET}"}`,
  `{"name":"Authorization","value":"Custom ${SECRET}"}`,
  String.raw`{\"name\":\"API_TOKEN\",\"value\":\"${SECRET}\"}`,
  `{ name: 'API_TOKEN', value: '${SECRET}' }`,
  `'x-api-key': [ '${SECRET}' ]`,
  `'set-cookie': [ 'theme=dark', 'session=${SECRET}' ]`,
  `password: "correct horse ${SECRET}"`,
  `{"password":"a\\"${SECRET}"}`,
  `https://ann:p/${SECRET}@example.com`,
  `https://ann:p&${SECRET}@example.com`,
  `https://ann:p,${SECRET}@example.com`,
  `https://ann:p ${SECRET}@example.com`,
  `refresh rt_${SECRET}`,
  `Google AIza${SECRET.repeat(3)}`,
  `Stripe ${'sk'}_live_${SECRET}`,
  `Hugging Face hf_${SECRET}`,
  `unknown ${'aB3'.repeat(9)}${SECRET.repeat(2)}`,
  `-----BEGIN RSA PRIVATE KEY-----
Proc-Type: 4,ENCRYPTED
DEK-Info: AES-128-CBC,00

${SECRET}
-----END RSA PRIVATE KEY-----`,
  `${SECRET}\n${SECRET}\n-----END PRIVATE KEY-----`,
  `-----BEGIN RSA PRIVATE KEY-----
Proc-Type: 4,ENCRYPTED
DEK-Info: AES-128-CBC,00

${SECRET}
${SECRET}`,
])('hides a secret in %s', (output) => {
  const result = outputForLog(output);

  expect(result).toContain('[hidden]');
  expect(result).not.toContain(SECRET);
});

it.each([
  ['token=123456', 'token=[hidden]'],
  ['token: ABCDEFGH', 'token: [hidden]'],
  ['secret: correct-horse-battery', 'secret: [hidden]'],
])('hides a simple value in %s', (output, expected) => {
  expect(outputForLog(output)).toBe(expected);
});

it.each([
  'TOKEN_LIMIT=1000000',
  'Unexpected token: {\n    at parse (/opt/index.js:1:2)',
  'SyntaxError: Unexpected token: identifier',
  'Error: credentials: invalid_grant',
  'input_tokens: 1234567, max_tokens=200000',
  '{"input_tokens":1234567}',
  'Authorization: failed because the header was empty',
  'Bearer authentication required',
  '{"code":"ERR_HTTP2_STREAM_ERROR"}',
  'GET http://localhost:3000/@scope/package 404',
  'at /usr/lib/node_modules/npm-registry-fetch/lib/check-response.js:12:5',
])('keeps %s', (output) => {
  expect(outputForLog(output)).toBe(output);
});

it('hides the home folder of the user only', () => {
  expect(outputForLog('ENOENT /home/ann/.codex, /home/anna/x, /home/ann')).toBe(
    'ENOENT ~/.codex, /home/anna/x, ~',
  );
});

it.each([
  ['?path=%2Fhome%2Fann%2Fx', '?path=~%2Fx'],
  ['projects/-home-ann-projects-murr/1', 'projects/~-projects-murr/1'],
  ['projects/-home-anna-murr/1', 'projects/-home-anna-murr/1'],
  [String.raw`C:\Users\Ann\x`, String.raw`~\x`],
  ['/mnt/c/Users/Ann/x', '~/x'],
])('hides the user in the path %s', (path, expected) => {
  expect(outputForLog(path)).toBe(expected);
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
  expect(result).toMatch(/x…x+"}\nthe reason$/);
});

it('keeps both ends of a long line', () => {
  const result = outputForLog(
    `API Error: 400 {"prompt":"${'x'.repeat(5_000)}","message":"low balance"}`,
  );

  expect(result).toMatch(/^API Error: 400 .*….*"low balance"}$/);
});

it('does not show a half of a secret at the cut', () => {
  const secret = `sk-${'s'.repeat(40)}`;

  expect(outputForLog(`${secret}\n${'y\n'.repeat(985)}`)).not.toContain('sss');
});

it.each([
  ['in the middle of a line', `\n${'y'.repeat(OUTPUT_SEARCH_LENGTH - 30)}`],
  ['in a line without end', 'y'.repeat(OUTPUT_SEARCH_LENGTH - 30)],
  ['before a long key', `sk-${'y'.repeat(OUTPUT_SEARCH_LENGTH - 40)}`],
])('does not show a secret whose start was not searched, %s', (_, rest) => {
  const secret = 's'.repeat(60);
  const result = outputForLog(`token=${secret} ${rest} the reason`);

  expect(result).not.toContain('sss');
  expect(result).toMatch(/the reason$/);
});

it.each([
  'token',
  'password-',
  '-eyJa',
  '://a:',
  'token   ',
  'authorization "',
])('is fast when a long output repeats %j', (part) => {
  const output = part.repeat(300_000 / part.length);
  const startedAt = performance.now();
  outputForLog(output);

  expect(performance.now() - startedAt).toBeLessThan(500);
});

it('hides quoted values, but not the text between apostrophes', () => {
  expect(
    hideQuoted(
      `can't read "a \\" b", 'c' or \`d\`: it doesn't match, expected \`"\``,
    ),
  ).toBe(
    `can't read [hidden], [hidden] or [hidden]: it doesn't match, expected [hidden]`,
  );
});
