import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { afterAll, beforeAll, expect, it } from 'vitest';

import { API_PREFIX } from '@murr/contracts/server/address';
import { CommonErrorCode } from '@murr/contracts/server/errors';
import {
  IdentityValidation,
  type AccountDto,
  type IdentityErrorCode,
} from '@murr/contracts/server/identity';

import { createApp } from '../../../../../test/create-app.js';

const withCode = (code: IdentityErrorCode) => ({ code });

const password = 'correct horse';
const daySeconds = 24 * 60 * 60;
let app: INestApplication;
let url: string;

beforeAll(async () => {
  app = await createApp();
  url = `${await app.getUrl()}${API_PREFIX}`;
});

afterAll(() => app?.close());

const post = (path: string, body: object = {}): Promise<Response> =>
  fetch(`${url}/auth/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

const me = (cookie = ''): Promise<Response> =>
  fetch(`${url}/auth/me`, { headers: { cookie } });

const sessionCookie = (response: Response): string =>
  response.headers.getSetCookie()[0]!.split(';')[0]!;

it('registers an account and signs it in', async () => {
  const response = await post('sign-up', {
    email: ' New@Example.com ',
    password,
  });

  expect(response.status).toBe(201);
  const account = await response.json();
  expect(account).toEqual({
    id: expect.any(String),
    email: 'new@example.com',
  });
  expect(response.headers.getSetCookie()[0]).toMatch(/HttpOnly; SameSite=Lax/);
  expect(await (await me(sessionCookie(response))).json()).toEqual(account);
});

it('signs in regardless of the email case', async () => {
  await post('sign-up', { email: 'case@example.com', password });

  const response = await post('sign-in', {
    email: 'CASE@example.com',
    password,
  });

  expect(response.status).toBe(200);
  expect((await me(sessionCookie(response))).status).toBe(200);
});

it('answers a wrong password and an unknown email the same way', async () => {
  await post('sign-up', { email: 'known@example.com', password });

  const answers = await Promise.all(
    [
      { email: 'known@example.com', password: 'wrong password' },
      { email: 'unknown@example.com', password },
    ].map(async (credentials) => {
      const response = await post('sign-in', credentials);
      return {
        cookies: response.headers.getSetCookie(),
        body: await response.json(),
      };
    }),
  );

  expect(answers[0]).toMatchObject({
    cookies: [],
    body: { statusCode: 401, ...withCode('INVALID_CREDENTIALS') },
  });
  expect(answers[1]).toEqual(answers[0]);
});

it('refuses an email that is already taken', async () => {
  const credentials = { email: 'taken@example.com', password };
  await post('sign-up', credentials);

  const response = await post('sign-up', credentials);

  expect(response.status).toBe(409);
  expect(await response.json()).toMatchObject(withCode('EMAIL_ALREADY_TAKEN'));
});

it.each([
  [
    { email: 'not-an-email', password },
    { email: IdentityValidation.EmailInvalid },
  ],
  [
    { email: 'short@example.com', password: '1234567' },
    { password: IdentityValidation.PasswordTooShort },
  ],
])('rejects invalid credentials %o', async (credentials, fields) => {
  const response = await post('sign-up', credentials);

  expect(response.status).toBe(400);
  expect(await response.json()).toMatchObject({
    code: CommonErrorCode.ValidationFailed,
    fields,
  });
});

it('keeps the health check public', async () => {
  expect((await fetch(`${url}/health`)).status).toBe(200);
});

it('clears the cookie on sign-out', async () => {
  const response = await post('sign-out');

  expect(response.status).toBe(204);
  expect(sessionCookie(response)).toBe('murr_session=');
});

it.each([
  ['renews a 30-day session in its second half', 30, 16, 2],
  ['keeps a 30-day session in its first half', 30, 14, 0],
  ['renews a one-day session in its second half', 1, 0.6, 2],
  ['keeps a one-day session in its first half', 1, 0.4, 0],
])('%s', async (_, lifetimeDays, ageDays, renewedCookies) => {
  const signedUp = await post('sign-up', {
    email: `age-${ageDays}@example.com`,
    password,
  });
  const account = (await signedUp.json()) as AccountDto;
  const jwt = new JwtService({ secret: process.env.JWT_SECRET! });
  const { sub, sid } = jwt.decode<{ sub: string; sid: string }>(
    sessionCookie(signedUp).split('=')[1]!,
  );
  const token = await jwt.signAsync(
    { sub, sid, iat: Math.floor(Date.now() / 1000 - ageDays * daySeconds) },
    { expiresIn: lifetimeDays * daySeconds },
  );

  const response = await me(`murr_session=${token}`);

  expect(response.status).toBe(200);
  expect(response.headers.getSetCookie()).toHaveLength(renewedCookies);
  if (renewedCookies)
    expect(await (await me(sessionCookie(response))).json()).toEqual(account);
});

const signToken = (secret: string, expiresIn: number): Promise<string> =>
  new JwtService({ secret }).signAsync(
    {},
    { subject: '01942a6b-7c1e-7000-8000-000000000000', expiresIn },
  );

it.each([
  ['a missing token', async () => ''],
  ['a malformed token', async () => 'garbage'],
  ['a foreign token', () => signToken('x'.repeat(32), 60)],
  ['an expired token', () => signToken(process.env.JWT_SECRET!, -1)],
  ['an unknown account', () => signToken(process.env.JWT_SECRET!, 60)],
])('does not authenticate %s', async (_, token) => {
  const response = await me(`murr_session=${await token()}`);

  expect(response.status).toBe(401);
  expect(await response.json()).toMatchObject(withCode('UNAUTHENTICATED'));
});
