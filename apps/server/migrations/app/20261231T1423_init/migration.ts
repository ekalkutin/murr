#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/a56c173817169175d80103c42845a7c2062db63a03b8b30bf3894343fe655002/contract';
import endContract from '../../snapshots/a56c173817169175d80103c42845a7c2062db63a03b8b30bf3894343fe655002/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, fn, primaryKey, sql } from '@prisma/orm-postgres/migration';

export default class M extends Migration<never, End> {
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createSchema({ schema: 'identity' }),
      this.createSchema({ schema: 'public' }),
      this.createSchema({ schema: 'workspaces' }),
      this.createTable({
        schema: 'identity',
        table: 'account',
        columns: [
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('email', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('passwordHash', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'workspaces',
        table: 'member',
        columns: [
          col('accountId', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('workspaceId', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
        ],
        constraints: [primaryKey(['workspaceId', 'accountId'])],
      }),
      this.createTable({
        schema: 'workspaces',
        table: 'workspace',
        columns: [
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.addUnique({
        schema: 'identity',
        table: 'account',
        constraint: 'account_email_key',
        columns: ['email'],
      }),
      this.createIndex({
        schema: 'workspaces',
        table: 'member',
        index: 'member_accountId_idx_cbfb3085',
        columns: ['accountId'],
      }),
      this.createIndex({
        schema: 'workspaces',
        table: 'member',
        index: 'member_workspaceId_idx_ba65f874',
        columns: ['workspaceId'],
      }),
      this.addForeignKey({
        schema: 'workspaces',
        table: 'member',
        foreignKey: {
          name: 'member_accountId_fkey',
          columns: ['accountId'],
          references: { schema: 'identity', table: 'account', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'workspaces',
        table: 'member',
        foreignKey: {
          name: 'member_workspaceId_fkey',
          columns: ['workspaceId'],
          references: { schema: 'workspaces', table: 'workspace', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
