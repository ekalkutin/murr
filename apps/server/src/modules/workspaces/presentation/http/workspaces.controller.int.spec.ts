import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { IdentityApi } from '@murr/contracts/server/identity';
import { WorkspacesApi } from '@murr/contracts/server/workspaces';

import { AppModule } from '../../../../app.module.js';
import { WorkspaceRepository } from '../../application/ports/index.js';

const password = 'correct horse';
let app: INestApplication;
let url: string;

beforeEach(async () => {
  const module = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  app = module.createNestApplication({ logger: false });
  await app.listen(0, '127.0.0.1');
  url = await app.getUrl();
});

afterEach(() => app?.close());

const signUp = (email: string): Promise<Response> =>
  fetch(`${url}${IdentityApi.SignUp}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });

const listWorkspaces = (cookie = ''): Promise<Response> =>
  fetch(`${url}${WorkspacesApi.List}`, { headers: { cookie } });

const sessionCookie = (response: Response): string =>
  response.headers.getSetCookie()[0]!.split(';')[0]!;

it('gives every new account its own workspace', async () => {
  const first = sessionCookie(await signUp('first@example.com'));
  const second = sessionCookie(await signUp('second@example.com'));

  expect(await (await listWorkspaces(first)).json()).toEqual([
    { id: expect.any(String), name: 'first' },
  ]);
  expect(await (await listWorkspaces(second)).json()).toEqual([
    { id: expect.any(String), name: 'second' },
  ]);
});

it('does not keep an account without a workspace', async () => {
  const save = vi
    .spyOn(app.get(WorkspaceRepository), 'save')
    .mockRejectedValueOnce(new Error('stop'));

  expect((await signUp('retry@example.com')).status).toBe(500);
  expect(save).toHaveBeenCalledOnce();
  expect((await signUp('retry@example.com')).status).toBe(201);
});

it('requires a session', async () => {
  expect((await listWorkspaces()).status).toBe(401);
});
