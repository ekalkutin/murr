import { Module } from '@nestjs/common';

import { LinksModule } from '../modules/links/index.js';
import { MachineModule } from '../modules/machine/index.js';
import { RuntimeModule } from '../modules/runtime/index.js';
import { ServiceModule } from '../modules/service/index.js';
import { UpdateModule } from '../modules/update/index.js';

import { COMMANDS } from './commands/index.js';

@Module({
  imports: [
    LinksModule,
    MachineModule,
    RuntimeModule,
    ServiceModule,
    UpdateModule,
  ],
  providers: COMMANDS,
})
export class CliModule {}
