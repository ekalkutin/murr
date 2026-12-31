import { AsyncLocalStorage } from 'node:async_hooks';

import { Injectable } from '@nestjs/common';
import type {
  PostgresQueryMembers,
  PostgresTransactionContext,
} from '@prisma/orm-postgres/runtime';

import type { Contract } from './generated/contract.js';
import { PrismaService } from './prisma.service.js';

interface ActiveTransaction {
  readonly context: PostgresTransactionContext<Contract>;
  nestedFailure?: { readonly cause: unknown };
  finished?: boolean;
}

const selectOne = async (
  members: PostgresQueryMembers<Contract>,
): Promise<void> => {
  await members.execute(members.raw.sql`SELECT 1`.affectedCount().build());
};

@Injectable()
export class Database {
  readonly #current = new AsyncLocalStorage<ActiveTransaction>();

  constructor(private readonly prisma: PrismaService) {}

  public get reader(): PostgresQueryMembers<Contract> {
    return this.#active?.context ?? this.prisma.client;
  }

  public get writer(): PostgresQueryMembers<Contract> {
    const transaction = this.#active;
    if (!transaction) throw new Error('Write outside of UnitOfWork.run()');

    return transaction.context;
  }

  public ping(): Promise<void> {
    return selectOne(this.prisma.client);
  }

  public async transaction<T>(work: () => Promise<T>): Promise<T> {
    const outer = this.#active;
    if (outer) return this.#join(outer, work);

    return this.prisma.client.transaction(async (context) => {
      await context.execute(
        context.raw.sql`SET TRANSACTION READ WRITE`.affectedCount().build(),
      );

      const transaction: ActiveTransaction = { context };
      try {
        const result = await this.#current.run(transaction, work);
        await this.#assertCommittable(transaction);

        return result;
      } finally {
        transaction.finished = true;
      }
    });
  }

  get #active(): ActiveTransaction | undefined {
    const transaction = this.#current.getStore();
    if (transaction?.finished) {
      throw new Error(
        'UnitOfWork.run() has already finished, await all work started inside it',
      );
    }

    return transaction;
  }

  async #join<T>(
    transaction: ActiveTransaction,
    work: () => Promise<T>,
  ): Promise<T> {
    try {
      return await work();
    } catch (error) {
      transaction.nestedFailure ??= { cause: error };
      throw error;
    }
  }

  async #assertCommittable({
    context,
    nestedFailure,
  }: ActiveTransaction): Promise<void> {
    if (nestedFailure) {
      throw new Error('Nested UnitOfWork.run() failed', nestedFailure);
    }

    // После ошибки запроса PostgreSQL молча выполняет ROLLBACK вместо COMMIT.
    try {
      await selectOne(context);
    } catch (error) {
      throw new Error('Transaction cannot be committed', { cause: error });
    }
  }
}
