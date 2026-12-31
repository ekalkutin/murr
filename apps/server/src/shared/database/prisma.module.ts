import { Global, Module } from '@nestjs/common';

import { UnitOfWork } from '../kernel/index.js';

import { Database } from './database.js';
import { PrismaService } from './prisma.service.js';
import { UnitOfWorkImpl } from './unit-of-work.impl.js';

@Global()
@Module({
  providers: [
    PrismaService,
    Database,
    { provide: UnitOfWork, useClass: UnitOfWorkImpl },
  ],
  exports: [Database, UnitOfWork],
})
export class PrismaModule {}
