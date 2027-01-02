import { homedir } from 'node:os';
import { join } from 'node:path';

import { Module } from '@nestjs/common';

import { murrHome } from '../../shared/murr-home.js';

import { AgentFolders } from './application/agent-folders.js';
import { AgentsMemory } from './application/agents-memory.js';
import { AgentsStore } from './application/agents-store.js';
import { KnownAgents } from './application/known-agents.js';
import { AgentFoldersImpl } from './infrastructure/agent-folders.impl.js';
import { AgentsStoreImpl } from './infrastructure/agents-store.impl.js';

@Module({
  providers: [
    KnownAgents,
    AgentsMemory,
    {
      provide: AgentsStore,
      useFactory: () => new AgentsStoreImpl(murrHome()),
    },
    {
      provide: AgentFolders,
      useFactory: (agents: KnownAgents) =>
        new AgentFoldersImpl(join(homedir(), 'Murr'), agents),
      inject: [KnownAgents],
    },
  ],
  exports: [AgentFolders, AgentsMemory, KnownAgents],
})
export class AgentsModule {}
