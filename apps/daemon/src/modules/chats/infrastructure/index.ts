import { join } from 'node:path';

import type { Provider } from '@nestjs/common';

import { murrHome } from '../../../shared/murr-home.js';
import { AgentFolders } from '../../agents/index.js';
import { GitHub, GitHubSkills } from '../../skills/index.js';
import {
  AgentFolder,
  AgentMemory,
  AgentRuntime,
  AgentSkills,
  ChatStorage,
  MachineMcpServers,
} from '../application/ports/index.js';

import { AgentMemoryImpl } from './adapters/agent-memory.impl.js';
import { AgentRuntimeImpl } from './adapters/agent-runtime.impl.js';
import { AgentSkillsImpl } from './adapters/agent-skills.impl.js';
import { ChatStorageImpl } from './adapters/chat-storage.impl.js';
import { MachineMcpServersImpl } from './adapters/machine-mcp-servers.impl.js';
import { LocalClients } from './local-socket/local-clients.js';

export { LocalClients } from './local-socket/local-clients.js';

export const INFRASTRUCTURE_PROVIDERS: Provider[] = [
  {
    provide: ChatStorage,
    useFactory: () => new ChatStorageImpl(join(murrHome(), 'chats.db')),
  },
  { provide: AgentRuntime, useClass: AgentRuntimeImpl },
  { provide: AgentMemory, useClass: AgentMemoryImpl },
  { provide: AgentSkills, useClass: AgentSkillsImpl },
  { provide: MachineMcpServers, useClass: MachineMcpServersImpl },
  {
    provide: GitHubSkills,
    useFactory: () => new GitHubSkills(new GitHub(fetch)),
  },
  { provide: AgentFolder, useExisting: AgentFolders },
  LocalClients,
];
