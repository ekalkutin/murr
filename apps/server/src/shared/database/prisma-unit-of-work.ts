import { Injectable } from '@nestjs/common';

import { UnitOfWork } from '../kernel/index.js';

import { Database } from './database.js';

@Injectable()
export class PrismaUnitOfWork extends UnitOfWork {
  constructor(private readonly database: Database) {
    super();
  }

  override run<T>(work: () => Promise<T>): Promise<T> {
    return this.database.transaction(work);
  }
}
