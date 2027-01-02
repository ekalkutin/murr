import { expect, it, vi } from 'vitest';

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

it.each([
  'invalid type: string "my value", expected a map',
  'unknown variant `my value`, expected a map',
])('does not show the settings of Codex in "%s"', async (reason) => {
  vi.stubEnv('HOME', '/home/ann');
  const detector = new CodexDetector(
    installed('codex-cli 0.180.0', {
      stderr: `Error loading configuration: /home/ann/.codex/config.toml:1:7: ${reason}`,
    }),
    latest(null),
  );

  await expect(detector.detect()).rejects.toThrow(
    /^Error loading configuration: ~\/\.codex\/config\.toml:1:7: .*\[hidden\], expected a map$/,
  );
  vi.unstubAllEnvs();
});

it.each(['my value', '{"loggedIn":"my value"}'])(
  'does not show the unexpected answer of Claude Code %s',
  async (stdout) => {
    const detector = new ClaudeCodeDetector(
      installed('2.1.358 (Claude Code)', { stdout }),
      latest(null),
    );

    await expect(detector.detect()).rejects.toThrow(
      /^Claude Code did not tell its sign-in status as expected$/,
    );
  },
);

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
