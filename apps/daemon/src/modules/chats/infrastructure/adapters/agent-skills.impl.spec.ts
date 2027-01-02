import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, expect, it } from 'vitest';

import { ChatsErrorCode } from '@murr/contracts/daemon/chats';
import type { MachineAgentDto } from '@murr/contracts/server/machines';

import { KnownAgents } from '../../../agents/index.js';
import { AgentFoldersImpl } from '../../../agents/infrastructure/agent-folders.impl.js';
import { GitHubSkills, type GitHub } from '../../../skills/index.js';
import {
  packRepository,
  skillFile,
} from '../../../skills/testing/pack-repository.js';

import { AgentSkillsImpl } from './agent-skills.impl.js';

const [ann, bob] = [crypto.randomUUID(), crypto.randomUUID()];
const agents = new KnownAgents();
let root: string;
let skills: AgentSkillsImpl;

beforeEach(() => {
  Logger.overrideLogger(false);
  root = mkdtempSync(join(tmpdir(), 'murr-agents-'));
  agents.replace([ann, bob].map((id) => ({ id }) as MachineAgentDto));
  const github = new GitHubSkills({
    refsOf: async () => new Map([['HEAD', 'a'.repeat(40)]]),
    archiveOf: () =>
      packRepository({
        'pdf/SKILL.md': skillFile('pdf'),
        'lint/SKILL.md': skillFile('lint'),
      }),
  } as unknown as GitHub);
  skills = new AgentSkillsImpl(
    agents,
    new AgentFoldersImpl(root, agents),
    github,
  );
});
afterEach(() => rmSync(root, { recursive: true }));

it('gives skills to one agent only, several at once', async () => {
  const found = await skills.find('github.com/ann/kit');
  await Promise.all(
    found.map(({ source }) => skills.install({ agentId: ann, source })),
  );

  expect((await skills.list(ann)).map(({ name }) => name)).toEqual([
    'lint',
    'pdf',
  ]);
  expect(await skills.list(bob)).toEqual([]);
});

it('does not bring back the folder of an agent deleted during the download', async () => {
  const [found] = await skills.find('github.com/ann/kit');
  const installation = skills.install({ agentId: ann, source: found!.source });
  agents.replace([]);

  await expect(installation).rejects.toMatchObject({
    code: ChatsErrorCode.AgentNotFound,
  });
  expect(existsSync(join(root, ann))).toBe(false);
});

it('passes the reason on', async () => {
  await expect(skills.find('https://evil.com/a/b')).rejects.toMatchObject({
    code: ChatsErrorCode.SkillLinkInvalid,
  });
});
