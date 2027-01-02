import { generateKeyPairSync } from 'node:crypto';

import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { z } from 'zod';

import { API_PREFIX } from '@murr/contracts/server/address';
import {
  AgentsApi,
  agentSchema,
  AgentsErrorCode,
  AgentsLimits,
  AgentsValidation,
  AvatarKind,
  PermissionMode,
  type AgentDto,
  type CreateAgentDto,
  type UpdateAgentDto,
} from '@murr/contracts/server/agents';
import { accountSchema, IdentityApi } from '@murr/contracts/server/identity';
import {
  MachinesApi,
  RuntimeKind,
  RuntimeStatus,
} from '@murr/contracts/server/machines';

import { createApp } from '../../../../../test/create-app.js';
import { Database } from '../../../../shared/database/index.js';
import { UnitOfWork } from '../../../../shared/kernel/index.js';

type Owner = Readonly<{
  cookie: string;
  machineId: string;
  runtimeId: string;
}>;

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);
const uploaded = {
  kind: AvatarKind.Image,
  image: PNG.toString('base64'),
} as const;
const generated = {
  kind: AvatarKind.Generated,
  shape: 'cercle',
  expression: 'curieux',
  color: 'bleu',
} as const;

/** С первой попытки гонка проявляется не всегда. */
const CONCURRENT_ATTEMPTS = 20;

let app: INestApplication;
let url: string;
let owner: Owner;
let stranger: Owner;

const request = (
  method: string,
  path: string,
  { cookie = '', body }: { cookie?: string; body?: object } = {},
): Promise<Response> =>
  fetch(`${url}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', cookie },
    body: body && JSON.stringify(body),
  });

const signUp = async (email: string): Promise<Owner> => {
  const response = await request('POST', IdentityApi.SignUp, {
    body: { email, password: 'correct horse' },
  });
  const cookie = response.headers.getSetCookie()[0]!.split(';')[0]!;
  const { id: ownerId } = accountSchema.parse(await response.json());

  return app.get(UnitOfWork).run(async () => {
    const { Machine, Runtime } = app.get(Database).writer.orm.machines;
    const machine = await Machine.create({
      ownerId,
      name: 'home-pc',
      publicKey: generateKeyPairSync('ed25519')
        .publicKey.export({ type: 'spki', format: 'der' })
        .toString('base64'),
    });
    const runtime = await Runtime.create({
      machineId: machine.id,
      kind: RuntimeKind.Codex,
      status: RuntimeStatus.Ready,
    });

    return { cookie, machineId: machine.id, runtimeId: runtime.id };
  });
};

const create = (
  { cookie, runtimeId }: Owner,
  overrides: Partial<CreateAgentDto> = {},
): Promise<Response> =>
  request('POST', AgentsApi.Create, {
    cookie,
    body: {
      name: `agent-${crypto.randomUUID().slice(0, 8)}`,
      description: 'Checks pull requests',
      instructions: 'Be brief.',
      avatar: generated,
      runtimeId,
      ...overrides,
    },
  });

const createAgent = async (
  overrides?: Partial<CreateAgentDto>,
): Promise<AgentDto> =>
  agentSchema.parse(await (await create(owner, overrides)).json());

const agentPath = (id: string) => AgentsApi.Update.replace(':agentId', id);

const update = (
  { cookie }: Owner,
  { id, ...agent }: AgentDto,
  changes: Partial<UpdateAgentDto>,
): Promise<Response> =>
  request('PUT', agentPath(id), { cookie, body: { ...agent, ...changes } });

const imageStatus = async ({ avatar }: AgentDto): Promise<number> => {
  if (avatar.kind !== AvatarKind.Image) throw new Error('Expected an image');
  const path = AgentsApi.AvatarImage.replace(':imageId', avatar.imageId);
  return (await request('GET', path, owner)).status;
};

const listAgents = async ({ cookie }: Owner): Promise<AgentDto[]> =>
  z
    .array(agentSchema)
    .parse(await (await request('GET', AgentsApi.List, { cookie })).json());

beforeAll(async () => {
  app = await createApp();
  url = `${await app.getUrl()}${API_PREFIX}`;
  owner = await signUp('owner@example.com');
  stranger = await signUp('stranger@example.com');
});

afterAll(() => app?.close());

it('creates an agent that only its owner sees', async () => {
  const agent = await createAgent({ name: 'Reviewer' });

  expect(agent).toMatchObject({
    name: 'Reviewer',
    avatar: generated,
    runtimeId: owner.runtimeId,
  });
  expect(await listAgents(owner)).toContainEqual(agent);
  expect(await listAgents(stranger)).toEqual([]);
});

it('does not give one name to two agents of an account', async () => {
  await createAgent({ name: 'Мурзик' });

  const response = await create(owner, { name: 'мурзик' });

  expect(response.status).toBe(409);
  expect(await response.json()).toMatchObject({
    code: AgentsErrorCode.AgentNameTaken,
  });
  expect((await create(stranger, { name: 'Мурзик' })).status).toBe(201);
});

it('does not run an agent on a machine of another account', async () => {
  for (const runtimeId of [stranger.runtimeId, crypto.randomUUID()]) {
    const response = await create(owner, { runtimeId });

    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({
      code: AgentsErrorCode.RuntimeNotFound,
    });
  }
});

it('creates an agent without instructions', async () => {
  expect(await createAgent({ instructions: ' ' })).toMatchObject({
    instructions: '',
  });
});

it('explains which fields are missing', async () => {
  const response = await create(owner, {
    name: '',
    description: ' ',
    runtimeId: '',
  });

  expect(response.status).toBe(400);
  expect(await response.json()).toMatchObject({
    fields: {
      name: AgentsValidation.NameRequired,
      description: AgentsValidation.DescriptionRequired,
      runtimeId: AgentsValidation.RuntimeRequired,
    },
  });
});

it('shows an uploaded avatar only to the owner', async () => {
  const { avatar } = await createAgent({
    avatar: uploaded,
  });
  if (avatar.kind !== AvatarKind.Image) throw new Error('Expected an image');
  const path = AgentsApi.AvatarImage.replace(':imageId', avatar.imageId);

  const response = await request('GET', path, owner);

  expect(response.status).toBe(200);
  expect(response.headers.get('content-type')).toBe('image/png');
  expect(response.headers.get('cache-control')).toContain('immutable');
  expect(Buffer.from(await response.arrayBuffer())).toEqual(PNG);

  const denied = await request('GET', path, stranger);
  expect(denied.status).toBe(404);
  expect(denied.headers.get('cache-control') ?? '').not.toContain('immutable');
  expect((await request('GET', path)).status).toBe(401);
});

it('does not accept other files as an avatar', async () => {
  const response = await create(owner, {
    avatar: {
      kind: AvatarKind.Image,
      image: Buffer.from('<svg onload="alert(1)"/>').toString('base64'),
    },
  });

  expect(response.status).toBe(422);
  expect(await response.json()).toMatchObject({
    code: AgentsErrorCode.AvatarImageInvalid,
  });
});

it('accepts the largest allowed agent', async () => {
  const image = Buffer.alloc(AgentsLimits.avatarImageMaxBytes);
  PNG.copy(image);

  const response = await create(owner, {
    instructions: 'ж'.repeat(AgentsLimits.instructionsMaxLength),
    avatar: { kind: AvatarKind.Image, image: image.toString('base64') },
  });

  expect(response.status).toBe(201);
});

it('keeps an agent when its machine is unpaired', async () => {
  const visitor = await signUp('visitor@example.com');
  await create(visitor);

  const response = await request(
    'DELETE',
    MachinesApi.Unpair.replace(':machineId', visitor.machineId),
    visitor,
  );

  expect(response.status).toBe(204);
  expect(await listAgents(visitor)).toMatchObject([{ runtimeId: null }]);
});

it('updates an agent', async () => {
  const agent = await createAgent({ name: 'Writer' });
  const changes = {
    name: 'writer',
    description: 'Edits texts',
    instructions: '',
    avatar: { ...generated, color: 'rose' },
    runtimeId: null,
  } as const;

  const response = await update(owner, agent, changes);

  expect(response.status).toBe(200);
  const updated = agentSchema.parse(await response.json());
  expect(updated).toEqual({
    id: agent.id,
    permissionMode: PermissionMode.Ask,
    folders: [],
    ...changes,
  });
  expect(await listAgents(owner)).toContainEqual(updated);
});

it('asks for permissions until the user allows to decide without them', async () => {
  const agent = await createAgent();
  expect(agent.permissionMode).toBe(PermissionMode.Ask);

  await update(owner, agent, { permissionMode: PermissionMode.Auto });
  const response = await request('PUT', agentPath(agent.id), {
    cookie: owner.cookie,
    body: {
      name: agent.name,
      description: 'Renamed by a client that does not know about the mode',
      instructions: '',
      avatar: generated,
      runtimeId: agent.runtimeId,
    },
  });

  expect(await response.json()).toMatchObject({
    permissionMode: PermissionMode.Auto,
  });
});

it('accepts only full paths to folders and keeps each of them once', async () => {
  const folders = ['/home/ann/murr', 'C:\\projects', '/home/ann/murr'];

  expect((await createAgent({ folders })).folders).toEqual([
    '/home/ann/murr',
    'C:\\projects',
  ]);
  expect((await create(owner, { folders: ['../murr'] })).status).toBe(400);
});

it('does not rename an agent to a taken name', async () => {
  await createAgent({ name: 'Taken' });

  const response = await update(owner, await createAgent(), { name: 'taken' });

  expect(response.status).toBe(409);
});

it('does not move an agent to a machine of another account', async () => {
  const { runtimeId } = stranger;

  const response = await update(owner, await createAgent(), { runtimeId });

  expect(response.status).toBe(404);
  expect(await response.json()).toMatchObject({
    code: AgentsErrorCode.RuntimeNotFound,
  });
});

it('keeps an uploaded avatar until another one replaces it', async () => {
  const first = await createAgent({ avatar: uploaded });

  const renamed = await update(owner, first, { description: 'Same face' });
  expect(await renamed.json()).toMatchObject({ avatar: first.avatar });
  expect(await imageStatus(first)).toBe(200);

  const replaced = await update(owner, first, { avatar: uploaded });
  const second = agentSchema.parse(await replaced.json());
  expect(await imageStatus(first)).toBe(404);
  expect(await imageStatus(second)).toBe(200);

  expect((await update(owner, first, {})).status).toBe(404);

  await update(owner, second, { avatar: generated });
  expect(await imageStatus(second)).toBe(404);
});

it('deletes an agent with its avatar', async () => {
  const agent = await createAgent({ avatar: uploaded });

  const response = await request('DELETE', agentPath(agent.id), owner);

  expect(response.status).toBe(204);
  expect(await listAgents(owner)).not.toContainEqual(agent);
  expect(await imageStatus(agent)).toBe(404);
});

it('does not let another account change or delete an agent', async () => {
  const agent = await createAgent();
  const { runtimeId } = stranger;

  const responses = [
    await update(stranger, agent, { runtimeId }),
    await request('DELETE', agentPath(agent.id), stranger),
  ];

  for (const response of responses) {
    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({
      code: AgentsErrorCode.AgentNotFound,
    });
  }
  expect(await listAgents(owner)).toContainEqual(agent);
});

it('creates only one of two agents with the same name', async () => {
  const name = 'Twin';

  const responses = await Promise.all([
    create(owner, { name }),
    create(owner, { name }),
  ]);

  expect(responses.map(({ status }) => status).sort()).toEqual([201, 409]);
});

it('does not bring back an agent deleted during an update', async () => {
  for (let attempt = 0; attempt < CONCURRENT_ATTEMPTS; attempt++) {
    const agent = await createAgent();

    const [deleted] = await Promise.all([
      request('DELETE', agentPath(agent.id), owner),
      update(owner, agent, { description: 'Late' }),
    ]);

    expect(deleted.status).toBe(204);
    expect((await listAgents(owner)).map(({ id }) => id)).not.toContain(
      agent.id,
    );
  }
});

it('does not lose an avatar during concurrent updates', async () => {
  for (let attempt = 0; attempt < CONCURRENT_ATTEMPTS; attempt++) {
    const agent = await createAgent({ avatar: uploaded });

    await Promise.all([
      update(owner, agent, { avatar: uploaded }),
      update(owner, agent, { description: 'Same face' }),
    ]);

    const saved = (await listAgents(owner)).find(({ id }) => id === agent.id)!;
    expect(await imageStatus(saved)).toBe(200);
  }
});
