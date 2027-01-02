import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { expect, it, vi } from 'vitest';

import { PermissionMode } from '@murr/contracts/server/agents';

import type { OpenRuntimeSessionOptions } from '../../application/ports/index.js';
import { AcpSession } from '../acp/acp-session.js';
import { AdapterProcess } from '../acp/adapter-process.js';
import type { AdapterStore } from '../acp/adapter-store.js';
import type { Executables } from '../cli/executables.js';

import { ClaudeCodeLauncher } from './claude-code-launcher.impl.js';
import { CodexLauncher } from './codex-launcher.impl.js';

vi.mock('../acp/adapter-process.js');

const executables = {
  find: async () => ({ path: '/bin/cli', environment: () => ({}) }),
} as unknown as Executables;
const adapters = {
  provide: async () => '/adapter.js',
} as unknown as AdapterStore;

const open = async (
  Launcher: typeof ClaudeCodeLauncher | typeof CodexLauncher,
  hasMemory: boolean,
  changes: Partial<OpenRuntimeSessionOptions> = {},
) => {
  const openSession = vi
    .spyOn(AcpSession, 'open')
    .mockResolvedValue({} as AcpSession);
  const options = {
    folder: '/agent',
    additionalFolders: [],
    permissionMode: PermissionMode.Ask,
    instructions: '',
    hasMemory,
    ...changes,
  };
  await new Launcher(executables, adapters).open(options);

  return {
    setup: openSession.mock.lastCall![1].setup!(options),
    environment: vi.mocked(AdapterProcess).mock.lastCall![1],
  };
};

it('lets Claude change its memory in Murr without asking, and only there', async () => {
  const { setup, environment } = await open(ClaudeCodeLauncher, true);

  expect(setup).toMatchObject({
    mcpServers: [
      { name: 'murr', args: expect.arrayContaining(['--memory-of', '/agent']) },
    ],
    _meta: {
      claudeCode: { options: { allowedTools: ['mcp__murr__update_memory'] } },
    },
  });
  expect(environment.CLAUDE_CODE_DISABLE_AUTO_MEMORY).toBe('1');
});

it('lets Codex change its memory in Murr without asking, and only there', async () => {
  const { setup, environment } = await open(CodexLauncher, true);

  expect(setup).toMatchObject({
    mcpServers: [
      {
        name: 'murr',
        args: expect.arrayContaining(['--ask-user', '--memory-of', '/agent']),
      },
    ],
  });
  expect(JSON.parse(environment.CODEX_CONFIG!)).toMatchObject({
    features: { memories: false },
    memories: { use_memories: false, generate_memories: false },
    mcp_servers: { murr: { default_tools_approval_mode: 'approve' } },
  });
});

it('lets no files in the folder of the agent start programs in Codex', async () => {
  const { environment } = await open(CodexLauncher, false);

  expect(JSON.parse(environment.CODEX_CONFIG!)).toMatchObject({
    projects: { '/agent': { trust_level: 'untrusted' } },
  });
});

it('makes Claude ask before it changes its own settings', async () => {
  const { setup } = await open(ClaudeCodeLauncher, false);

  expect(setup._meta).toMatchObject({
    claudeCode: {
      options: {
        settings: {
          permissions: { ask: ['Edit(//agent/.claude/settings*.json)'] },
        },
      },
    },
  });
});

it('starts no tools without a need', async () => {
  const { setup } = await open(ClaudeCodeLauncher, false);

  expect(setup).toMatchObject({ mcpServers: [] });
});

const mcpServers = [
  {
    type: 'http',
    name: 'murr-shop',
    url: 'http://127.0.0.1:1/a',
    headers: [{ name: 'Authorization', value: 'Bearer a' }],
  },
] as const;

it('asks the user about every tool of an MCP server in Codex', async () => {
  const { setup, environment } = await open(CodexLauncher, false, {
    mcpServers: mcpServers.map((server) => ({
      ...server,
      headers: [...server.headers],
    })),
  });

  expect(setup.mcpServers?.at(-1)).toEqual(mcpServers[0]);
  expect(JSON.parse(environment.CODEX_CONFIG!)).toMatchObject({
    mcp_servers: {
      murr: { default_tools_approval_mode: 'approve' },
      'murr-shop': { default_tools_approval_mode: 'prompt' },
    },
  });
  expect(environment.NO_PROXY).toBe('127.0.0.1');
});

it('does not let Claude start MCP servers from files in its folders', async () => {
  const root = mkdtempSync(join(tmpdir(), 'murr-launchers-'));
  const folder = join(root, 'agent');
  mkdirSync(folder);
  const write = (path: string, ...names: string[]) =>
    writeFileSync(
      join(path, '.mcp.json'),
      JSON.stringify({
        mcpServers: Object.fromEntries(names.map((name) => [name, {}])),
      }),
    );
  write(root, 'above');
  write(folder, 'here', 'above');

  const { setup } = await open(ClaudeCodeLauncher, false, { folder });
  expect(setup._meta).toMatchObject({
    claudeCode: {
      options: { settings: { disabledMcpjsonServers: ['here', 'above'] } },
    },
  });
  rmSync(root, { recursive: true });
});
