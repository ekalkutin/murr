import type { INestApplication } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';

import { Database } from '../database/index.js';

import { HealthController } from './health.controller.js';
import { KernelExceptionFilter } from './kernel-exception.filter.js';

const ping = vi.fn<Database['ping']>();
let app: INestApplication;
let url: string;

beforeAll(async () => {
  const module = await Test.createTestingModule({
    controllers: [HealthController],
    providers: [
      { provide: Database, useValue: { ping } },
      { provide: APP_FILTER, useClass: KernelExceptionFilter },
    ],
  }).compile();
  app = module.createNestApplication({ logger: false });
  await app.listen(0, '127.0.0.1');
  url = `${await app.getUrl()}/health`;
});

afterAll(() => app?.close());

it('is healthy while the database answers', async () => {
  ping.mockResolvedValueOnce();

  const response = await fetch(url);

  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ status: 'ok' });
});

it('is unhealthy when the database does not answer', async () => {
  ping.mockRejectedValueOnce(new Error('connection refused'));

  const response = await fetch(url);

  expect(response.status).toBe(503);
  expect(await response.json()).toMatchObject({ code: 'DATABASE_UNAVAILABLE' });
});
