import { Global, Module } from '@nestjs/common';

import { UnitOfWork } from '../kernel/index.js';

import { Database } from './database.js';
import { PrismaUnitOfWork } from './prisma-unit-of-work.js';
import { PrismaService } from './prisma.service.js';

@Global()
@Module({
  providers: [
    PrismaService,
    Database,
    { provide: UnitOfWork, useClass: PrismaUnitOfWork },
  ],
  exports: [Database, UnitOfWork],
})
export class PrismaModule {}
