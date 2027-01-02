import { expect, it } from 'vitest';

import { RuntimeKind, RuntimeStatus } from '@murr/contracts/server/machines';

import type { Executables } from '../cli/executables.js';
import type { LatestVersions } from '../cli/latest-versions.js';

import { ClaudeCodeDetector } from './claude-code-detector.impl.js';
import { CodexDetector } from './codex-detector.impl.js';

type Output = { stdout?: string; stderr?: string };

/** CLI, который отвечает на `--version` и на вопрос о входе. */
const installed = (version: string, auth: Output = {}) =>
  ({
    find: async () => ({
      path: '/bin/cli',
      run: async (argument: string) => ({
        stdout: '',
        stderr: '',
        ...(argument === '--version' ? { stdout: version } : auth),
      }),
    }),
  }) as unknown as Executables;

const latest = (version: string | null) =>
  ({ find: async () => version }) as unknown as LatestVersions;

const claudeAuth = (loggedIn: boolean, authMethod: string): Output => ({
  stdout: JSON.stringify({ loggedIn, authMethod }),
});

it.each([
  [RuntimeStatus.Ready, claudeAuth(true, 'claude.ai')],
  [RuntimeStatus.Ready, claudeAuth(true, 'oauth_token')],
  [RuntimeStatus.SignedOut, claudeAuth(true, 'api_key')],
  [RuntimeStatus.SignedOut, claudeAuth(false, 'none')],
])('Claude Code is %s after %o', async (status, auth) => {
  const detector = new ClaudeCodeDetector(
    installed('2.1.358 (Claude Code)', auth),
    latest('2.1.358'),
  );

  expect(await detector.detect()).toEqual({
    kind: RuntimeKind.ClaudeCode,
    status,
    version: '2.1.358',
    availableVersion: null,
  });
});

it.each([
  [RuntimeStatus.Ready, 'Logged in using ChatGPT'],
  [RuntimeStatus.SignedOut, 'Logged in using an API key - sk-***'],
  [RuntimeStatus.SignedOut, 'Not logged in'],
])('Codex is %s after "%s"', async (status, stderr) => {
  const detector = new CodexDetector(
    installed('codex-cli 0.180.0', { stderr }),
    latest(null),
  );

  expect(await detector.detect()).toEqual({
    kind: RuntimeKind.Codex,
    status,
    version: '0.180.0',
    availableVersion: null,
  });
});

it('does not take a broken CLI for a signed out one', async () => {
  const detector = new CodexDetector(
    installed('codex-cli 0.180.0', { stderr: 'Error loading config.toml' }),
    latest(null),
  );

  await expect(detector.detect()).rejects.toThrow('config.toml');
});

it('asks to update a CLI that is too old', async () => {
  const detector = new CodexDetector(
    installed('codex-cli 0.99.0'),
    latest('0.180.0'),
  );

  expect(await detector.detect()).toMatchObject({
    status: RuntimeStatus.Outdated,
    version: '0.99.0',
    availableVersion: '0.180.0',
  });
});

it('notices that a CLI is not installed', async () => {
  const detector = new CodexDetector(
    {
      find: async () => null,
    } as unknown as Executables,
    latest('0.180.0'),
  );

  expect(await detector.detect()).toMatchObject({
    status: RuntimeStatus.NotInstalled,
    version: null,
  });
});
