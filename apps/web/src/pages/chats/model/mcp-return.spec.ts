// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest';

import { MCP_CALLBACK_PATH } from '@murr/contracts/daemon/chats';

import { Routes } from '../../../shared/config';
import { AccountStorage } from '../../../shared/session';

import { captureMcpReturn, forgetMcpReturn, getMcpReturn } from './mcp-return';
import { saveStartedMcpSignIn, startedMcpSignIn } from './started-mcp-sign-in';

const TARGET = { agentId: 'agent', serverId: 'server' };

afterEach(() => {
  forgetMcpReturn();
  localStorage.clear();
});

it('serves the page where the machine expects it', () => {
  expect(Routes.McpCallback).toBe(MCP_CALLBACK_PATH);
});

it('takes the code out of the address bar and stores it nowhere', () => {
  history.replaceState(null, '', `${MCP_CALLBACK_PATH}?code=secret&state=1`);
  captureMcpReturn();
  expect(location.href).not.toContain('secret');
  expect(getMcpReturn()).toBe('code=secret&state=1');
  expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain(
    'secret',
  );
});

it('leaves the query of other pages alone', () => {
  history.replaceState(null, '', '/agents?code=1');
  captureMcpReturn();
  expect(location.search).toBe('?code=1');
  expect(getMcpReturn()).toBeNull();
});

it('knows only the sign-in that this browser has started', () => {
  const storage = new AccountStorage('ann');
  expect(startedMcpSignIn(storage, 'code=1&state=m.1')).toBeNull();
  saveStartedMcpSignIn(storage, 'https://a.com/sign-in?state=m.1', TARGET);
  expect(startedMcpSignIn(storage, 'code=1&state=m.1')).toMatchObject(TARGET);
  expect(startedMcpSignIn(storage, 'code=1&state=m.2')).toBeNull();
  expect(startedMcpSignIn(storage, 'code=1')).toBeNull();
});
