import { AsyncLocalStorage } from 'node:async_hooks';

import { Injectable } from '@nestjs/common';
import type {
  PostgresQueryMembers,
  PostgresTransactionContext,
} from '@prisma/orm-postgres/runtime';

import type { Contract } from './generated/contract.js';
import { PrismaService } from './prisma.service.js';

@Injectable()
export class Database {
  readonly #current = new AsyncLocalStorage<
    PostgresTransactionContext<Contract>
  >();

  constructor(private readonly prisma: PrismaService) {}

  get reader(): PostgresQueryMembers<Contract> {
    return this.#current.getStore() ?? this.prisma.client;
  }

  get writer(): PostgresQueryMembers<Contract> {
    const transaction = this.#current.getStore();
    if (!transaction) throw new Error('Write outside of UnitOfWork.run()');

    return transaction;
  }

  async transaction<T>(work: () => Promise<T>): Promise<T> {
    if (this.#current.getStore()) return work();

    return this.prisma.client.transaction((transaction) =>
      this.#current.run(transaction, work),
    );
  }
}
