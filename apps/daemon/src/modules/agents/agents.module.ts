import { homedir } from 'node:os';
import { join } from 'node:path';

import { Module } from '@nestjs/common';

import { AgentFolders } from './application/agent-folders.js';
import { KnownAgents } from './application/known-agents.js';
import { AgentFoldersImpl } from './infrastructure/agent-folders.impl.js';

@Module({
  providers: [
    KnownAgents,
    {
      provide: AgentFolders,
      useFactory: (agents: KnownAgents) =>
        new AgentFoldersImpl(join(homedir(), 'Murr'), agents),
      inject: [KnownAgents],
    },
  ],
  exports: [AgentFolders, KnownAgents],
})
export class AgentsModule {}
