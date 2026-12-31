import { Controller, Get, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, expect, it } from 'vitest';

import { apiErrorSchema } from '@murr/contracts/server/errors';

import { AppModule } from '../../../app.module.js';
import { Public } from '../decorators/index.js';

const secret = 'smtp://user:password@mail';

@Public()
@Controller('broken')
class BrokenController {
  @Get()
  public fail(): never {
    throw new Error(secret);
  }
}

let app: INestApplication;
let url: string;

beforeAll(async () => {
  const module = await Test.createTestingModule({
    imports: [AppModule],
    controllers: [BrokenController],
  }).compile();
  app = module.createNestApplication({ logger: false });
  await app.listen(0, '127.0.0.1');
  url = await app.getUrl();
});

afterAll(() => app?.close());

const signIn = (body: string): Promise<Response> =>
  fetch(`${url}/auth/sign-in`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
  });

it.each([
  ['malformed JSON', 400, 'BAD_REQUEST', () => signIn('{')],
  ['an unknown route', 404, 'NOT_FOUND', () => fetch(`${url}/unknown`)],
  [
    'an oversized body',
    413,
    'PAYLOAD_TOO_LARGE',
    () => signIn(JSON.stringify({ email: 'x'.repeat(200_000) })),
  ],
  [
    'an unexpected error',
    500,
    'INTERNAL_SERVER_ERROR',
    () => fetch(`${url}/broken`),
  ],
  ['a kernel exception', 401, 'UNAUTHENTICATED', () => fetch(`${url}/auth/me`)],
])('answers %s with a code', async (_, statusCode, code, request) => {
  const response = await request();
  const body = await response.json();

  expect(response.status).toBe(statusCode);
  expect(body).toMatchObject({ statusCode, code });
  expect(apiErrorSchema.safeParse(body).success).toBe(true);
});

it('does not disclose details of an unexpected error', async () => {
  const response = await fetch(`${url}/broken`);

  expect(await response.text()).not.toContain('password');
});
