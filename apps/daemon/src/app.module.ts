import { Module } from '@nestjs/common';

import { CliModule } from './cli/index.js';

@Module({ imports: [CliModule] })
export class AppModule {}
