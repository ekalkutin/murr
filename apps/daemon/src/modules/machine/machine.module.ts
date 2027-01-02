import { Module } from '@nestjs/common';

import { AgentsModule } from '../agents/index.js';
import { ChatsModule } from '../chats/index.js';
import { LinksModule } from '../links/index.js';
import { McpModule } from '../mcp/index.js';
import { RuntimeModule } from '../runtime/index.js';
import { UpdateModule } from '../update/index.js';

import { APPLICATION_PROVIDERS } from './application/index.js';
import { INFRASTRUCTURE_PROVIDERS } from './infrastructure/index.js';

@Module({
  imports: [
    AgentsModule,
    ChatsModule,
    LinksModule,
    McpModule,
    RuntimeModule,
    UpdateModule,
  ],
  providers: [...APPLICATION_PROVIDERS, ...INFRASTRUCTURE_PROVIDERS],
  exports: APPLICATION_PROVIDERS,
})
export class MachineModule {}
