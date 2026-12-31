import { Controller, Get, Param, type INestApplication } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, expect, it } from 'vitest';

import {
  ConflictException,
  DomainException,
  ForbiddenException,
  InfrastructureException,
  NotFoundException,
  UnauthenticatedException,
} from '../kernel/index.js';

import { KernelExceptionFilter } from './kernel-exception.filter.js';

class SessionExpired extends UnauthenticatedException {}
class NotWorkspaceMember extends ForbiddenException {}
class WorkspaceNotFound extends NotFoundException {}
class EmailAlreadyTaken extends ConflictException {}
class LastOwnerCannotLeave extends DomainException {}
class MailServerUnavailable extends InfrastructureException {}

const secret = 'smtp://user:password@mail';
const errors: Record<string, Error> = {
  unauthenticated: new SessionExpired('SESSION_EXPIRED', 'Sign in again'),
  forbidden: new NotWorkspaceMember('NOT_WORKSPACE_MEMBER', 'Not a member'),
  'not-found': new WorkspaceNotFound('WORKSPACE_NOT_FOUND', 'No workspace'),
  conflict: new EmailAlreadyTaken('EMAIL_ALREADY_TAKEN', 'Email is taken'),
  domain: new LastOwnerCannotLeave('LAST_OWNER_CANNOT_LEAVE', 'Last owner'),
  infrastructure: new MailServerUnavailable('MAIL_UNAVAILABLE', secret),
  unknown: new Error(secret),
};

@Controller()
class FailingController {
  @Get(':name')
  fail(@Param('name') name: string): never {
    throw errors[name];
  }
}

let app: INestApplication;
let url: string;

beforeAll(async () => {
  const module = await Test.createTestingModule({
    controllers: [FailingController],
    providers: [{ provide: APP_FILTER, useClass: KernelExceptionFilter }],
  }).compile();
  app = module.createNestApplication({ logger: false });
  await app.listen(0, '127.0.0.1');
  url = await app.getUrl();
});

afterAll(() => app?.close());

it.each([
  ['unauthenticated', 401, 'SESSION_EXPIRED'],
  ['forbidden', 403, 'NOT_WORKSPACE_MEMBER'],
  ['not-found', 404, 'WORKSPACE_NOT_FOUND'],
  ['conflict', 409, 'EMAIL_ALREADY_TAKEN'],
  ['domain', 422, 'LAST_OWNER_CANNOT_LEAVE'],
  ['infrastructure', 503, 'MAIL_UNAVAILABLE'],
])('answers a %s exception with %i', async (name, statusCode, code) => {
  const response = await fetch(`${url}/${name}`);

  expect(response.status).toBe(statusCode);
  expect(await response.json()).toMatchObject({ statusCode, code });
});

it.each(['infrastructure', 'unknown'])(
  'does not disclose details of an %s exception',
  async (name) => {
    const response = await fetch(`${url}/${name}`);

    expect(await response.text()).not.toContain('password');
  },
);
