import { Module } from '@nestjs/common';

import { MachineModule } from '../modules/machine/index.js';
import { RuntimeModule } from '../modules/runtime/index.js';
import { ServiceModule } from '../modules/service/index.js';
import { UpdateModule } from '../modules/update/index.js';

import { COMMANDS } from './commands/index.js';

@Module({
  imports: [MachineModule, RuntimeModule, ServiceModule, UpdateModule],
  providers: COMMANDS,
})
export class CliModule {}
