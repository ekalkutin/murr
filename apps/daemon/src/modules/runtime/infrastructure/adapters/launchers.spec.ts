import { expect, it, vi } from 'vitest';

import { PermissionMode } from '@murr/contracts/server/agents';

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

it('starts no tools without a need', async () => {
  const { setup } = await open(ClaudeCodeLauncher, false);

  expect(setup).toMatchObject({ mcpServers: [] });
});
