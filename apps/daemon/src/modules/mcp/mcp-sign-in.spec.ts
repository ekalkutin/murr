import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import {
  ChatsErrorCode,
  machineIdOfMcpReturn,
} from '@murr/contracts/daemon/chats';

import { FakeMcpServer } from './testing/fake-mcp-server.js';
import { connectionTo, MACHINE_ID, openMcp, WEB } from './testing/open-mcp.js';

const serverId = crypto.randomUUID();
let directory: string;
let service: FakeMcpServer;
let mcp: ReturnType<typeof openMcp>;

beforeEach(async () => {
  Logger.overrideLogger(false);
  directory = mkdtempSync(join(tmpdir(), 'murr-mcp-'));
  service = await new FakeMcpServer('sign-in').start();
  mcp = openMcp(directory);
  save();
});

afterEach(() => {
  service.stop();
  rmSync(directory, { recursive: true });
});

const save = (changes: Parameters<typeof connectionTo>[1] = {}) =>
  mcp.signIns.save({
    serverId,
    name: 'shop',
    agentIds: [],
    connection: connectionTo(service.url, changes),
  });
const start = () => mcp.signIns.start({ serverId, return: WEB });
const signIn = async () =>
  mcp.signIns.finish(service.allow(await start()).search);
const current = () => mcp.servers.findUrl(serverId)?.connection.signIn;
const rejects = (action: Promise<unknown>, code: ChatsErrorCode) =>
  expect(action).rejects.toMatchObject({ code });

it('signs in through the page of Web', async () => {
  const url = new URL(await start());
  expect(url.searchParams.get('redirect_uri')).toBe(
    'https://murr.example.com/mcp-callback',
  );
  expect(url.searchParams.get('scope')).toBe('orders offline_access');
  expect(url.searchParams.get('resource')).toBe(service.url);

  const { search } = service.allow(url.href);
  expect(machineIdOfMcpReturn(search)).toBe(MACHINE_ID);
  await mcp.signIns.finish(search);
  expect(current()).toMatchObject({
    accessToken: expect.stringMatching(/^access-/),
  });
  // Ответ мог потеряться, и команду прислали ещё раз.
  await mcp.signIns.finish(search);
  expect(
    (await mcp.connections.check(mcp.servers.find(serverId)!)).result,
  ).toBe('works');
  expect(openMcp(directory).servers.find(serverId)).toEqual(
    mcp.servers.find(serverId),
  );
});

it('uses the app of the user', async () => {
  service.settings.hasRegistration = false;
  await rejects(start(), ChatsErrorCode.McpAppNeeded);

  service.clients.set('mine', { client_secret: 'app-secret' });
  save({ app: { clientId: 'mine', clientSecret: 'app-secret' } });
  await signIn();
  expect(current()).not.toBeNull();

  // Вход выдан приложению: без него продлить его нельзя.
  save({ app: null });
  expect(current()).toBeNull();
  await vi.waitFor(() => expect(service.revocations).toBe(1));
});

it('asks Google for a sign-in that can be renewed', async () => {
  Object.assign(service.settings, { isLikeGoogle: true, lifetimeSeconds: 0.5 });
  service.clients.set('mine', { client_secret: 'app-secret' });
  mcp = openMcp(directory, { googleOrigin: service.origin });
  save({ app: { clientId: 'mine', clientSecret: 'app-secret' } });

  for (const round of [1, 2]) {
    await signIn();
    const { accessToken, refreshToken } = current()!;
    expect(refreshToken).not.toBeNull();
    await vi.waitFor(async () => {
      await mcp.connections.check(mcp.servers.find(serverId)!);
      expect(service.renewals).toBe(round);
    });
    expect(current()).toMatchObject({ refreshToken });
    expect(current()!.accessToken).not.toBe(accessToken);
  }
});

it('sends the parameters of Google to nobody else', async () => {
  service.settings.isLikeGoogle = true;
  const query = new URL(await start()).searchParams;
  expect(query.has('access_type')).toBe(false);
  expect(query.has('prompt')).toBe(false);
});

it('says why it cannot start', async () => {
  const { settings } = service;
  settings.registrationStatus = 400;
  await rejects(start(), ChatsErrorCode.McpReturnRefused);
  settings.registrationStatus = 403;
  await rejects(start(), ChatsErrorCode.McpAppNeeded);
  settings.registrationStatus = 201;
  settings.hasPkce = false;
  await rejects(start(), ChatsErrorCode.McpSignInUnsupported);
  service.stop();
  await rejects(start(), ChatsErrorCode.McpSignInUnavailable);
});

it('refuses an answer that is foreign, late, or from another service', async () => {
  const { finish } = mcp.signIns;
  await rejects(
    finish.call(mcp.signIns, '?code=a&state=b'),
    ChatsErrorCode.McpSignInUnknown,
  );

  const answer = service.allow(await start());
  answer.searchParams.set('iss', 'https://evil.example.com');
  await rejects(
    mcp.signIns.finish(answer.search),
    ChatsErrorCode.McpSignInRefused,
  );

  const denied = service.allow(await start());
  denied.searchParams.delete('code');
  denied.searchParams.set('error', 'access_denied');
  await rejects(
    mcp.signIns.finish(denied.search),
    ChatsErrorCode.McpSignInRefused,
  );

  const late = service.allow(await start());
  mcp.signIns.remove(serverId);
  await rejects(
    mcp.signIns.finish(late.search),
    ChatsErrorCode.McpSignInUnknown,
  );
  await vi.waitFor(() => expect(service.revocations).toBe(1));
});

it('lets the user finish again when the service did not answer', async () => {
  const { search } = service.allow(await start());
  service.settings.isServiceDown = true;
  await rejects(
    mcp.signIns.finish(search),
    ChatsErrorCode.McpSignInUnavailable,
  );
  service.settings.isServiceDown = false;
  await mcp.signIns.finish(search);
  expect(current()).not.toBeNull();
});

it('forgets the sign-in first and then revokes it', async () => {
  await signIn();
  mcp.signIns.signOut(serverId);
  expect(current()).toBeNull();
  await vi.waitFor(() => expect(service.revocations).toBe(1));

  await signIn();
  mcp.signIns.remove(serverId);
  await vi.waitFor(() => expect(service.revocations).toBe(2));
});

it('waits for the browser on the machine itself', async () => {
  const probe = createServer().listen(0, '127.0.0.1');
  await new Promise((resolve) => probe.once('listening', resolve));
  const { port } = probe.address() as { port: number };
  await new Promise((resolve) => probe.close(resolve));
  const origin = `http://127.0.0.1:${port}`;

  mcp = openMcp(directory, { returnUrl: new URL(`${origin}/callback`) });
  const url = await mcp.signIns.start({
    serverId,
    return: { to: 'loopback' },
  });
  const { search } = service.allow(url);
  await vi.waitFor(async () =>
    expect((await fetch(`${origin}/other`)).status).toBe(404),
  );
  expect(await (await fetch(`${origin}/callback?state=a`)).text()).toContain(
    'не получилось',
  );
  expect(await (await fetch(`${origin}/callback${search}`)).text()).toContain(
    'Вход выполнен',
  );
  expect(current()).not.toBeNull();
});
