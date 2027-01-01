import {
  Controller,
  Get,
  HttpStatus,
  Param,
  type INestApplication,
} from '@nestjs/common';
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
} from '../../kernel/index.js';

import { KernelExceptionFilter } from './kernel-exception.filter.js';

class SessionExpired extends UnauthenticatedException {}
class NotMachineOwner extends ForbiddenException {}
class MachineNotFound extends NotFoundException {}
class EmailAlreadyTaken extends ConflictException {}
class RunAlreadyCompleted extends DomainException {}
class ChatArchived extends DomainException {
  override readonly status = HttpStatus.FORBIDDEN;
}
class MachineLimitReached extends DomainException {}
class MailServerUnavailable extends InfrastructureException {}

const secret = 'smtp://user:password@mail';
const errors: Record<string, Error> = {
  unauthenticated: new SessionExpired('Sign in again', 'SESSION_EXPIRED'),
  forbidden: new NotMachineOwner('Not an owner', 'NOT_MACHINE_OWNER'),
  'not-found': new MachineNotFound('No machine', 'MACHINE_NOT_FOUND'),
  conflict: new EmailAlreadyTaken('Email is taken', 'EMAIL_ALREADY_TAKEN'),
  domain: new RunAlreadyCompleted('Run is completed', 'RUN_ALREADY_COMPLETED'),
  'domain-with-own-status': new ChatArchived(
    'Chat is archived',
    'CHAT_ARCHIVED',
  ),
  infrastructure: new MailServerUnavailable(secret, 'MAIL_UNAVAILABLE', {
    params: { server: secret },
  }),
  'with-params': new MachineLimitReached('Too many', 'MACHINE_LIMIT_REACHED', {
    params: { limit: 5 },
  }),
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
  ['forbidden', 403, 'NOT_MACHINE_OWNER'],
  ['not-found', 404, 'MACHINE_NOT_FOUND'],
  ['conflict', 409, 'EMAIL_ALREADY_TAKEN'],
  ['domain', 422, 'RUN_ALREADY_COMPLETED'],
  ['domain-with-own-status', 403, 'CHAT_ARCHIVED'],
  ['infrastructure', 503, 'MAIL_UNAVAILABLE'],
])('answers a %s exception with %i', async (name, statusCode, code) => {
  const response = await fetch(`${url}/${name}`);

  expect(response.status).toBe(statusCode);
  expect(await response.json()).toMatchObject({ statusCode, code });
});

it('passes the params of an exception to the client', async () => {
  const response = await fetch(`${url}/with-params`);

  expect(await response.json()).toMatchObject({
    code: 'MACHINE_LIMIT_REACHED',
    params: { limit: 5 },
  });
});

it.each(['infrastructure', 'unknown'])(
  'does not disclose details of an %s exception',
  async (name) => {
    const response = await fetch(`${url}/${name}`);

    expect(await response.text()).not.toContain('password');
  },
);
