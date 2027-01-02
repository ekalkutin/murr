import { Module } from '@nestjs/common';

import { AgentsModule } from '../agents/index.js';
import { McpModule } from '../mcp/index.js';
import { RuntimeModule } from '../runtime/index.js';

import { Chats } from './application/chats.js';
import { ChatStorage } from './application/ports/index.js';
import {
  INFRASTRUCTURE_PROVIDERS,
  LocalClients,
} from './infrastructure/index.js';

@Module({
  imports: [AgentsModule, McpModule, RuntimeModule],
  providers: [Chats, ...INFRASTRUCTURE_PROVIDERS],
  exports: [Chats, ChatStorage, LocalClients],
})
export class ChatsModule {}
