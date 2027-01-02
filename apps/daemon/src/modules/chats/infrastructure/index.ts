import { join } from 'node:path';

import type { Provider } from '@nestjs/common';

import { murrHome } from '../../../shared/murr-home.js';
import { AgentFolders } from '../../agents/index.js';
import {
  AgentFolder,
  AgentRuntime,
  ChatStorage,
} from '../application/ports/index.js';

import { AgentRuntimeImpl } from './adapters/agent-runtime.impl.js';
import { ChatStorageImpl } from './adapters/chat-storage.impl.js';
import { LocalClients } from './local-socket/local-clients.js';

export { LocalClients } from './local-socket/local-clients.js';

export const INFRASTRUCTURE_PROVIDERS: Provider[] = [
  {
    provide: ChatStorage,
    useFactory: () => new ChatStorageImpl(join(murrHome(), 'chats.db')),
  },
  { provide: AgentRuntime, useClass: AgentRuntimeImpl },
  { provide: AgentFolder, useExisting: AgentFolders },
  LocalClients,
];
