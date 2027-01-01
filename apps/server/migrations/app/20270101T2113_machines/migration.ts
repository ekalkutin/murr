#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/a56c173817169175d80103c42845a7c2062db63a03b8b30bf3894343fe655002/contract';
import startContract from '../../snapshots/a56c173817169175d80103c42845a7c2062db63a03b8b30bf3894343fe655002/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/b8155b42002e7052e029365069e87cec935c5f4787970d22e73db203fa7ed9b8/contract';
import endContract from '../../snapshots/b8155b42002e7052e029365069e87cec935c5f4787970d22e73db203fa7ed9b8/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, fn, primaryKey, sql } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createSchema({ schema: 'machines' }),
      this.createTable({
        schema: 'machines',
        table: 'machine',
        columns: [
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('lastSeenAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('ownerId', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('publicKey', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('workspaceId', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'machines',
        table: 'pairing_code',
        columns: [
          col('expiresAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('ownerId', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('value', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('workspaceId', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
        ],
        constraints: [primaryKey(['value'])],
      }),
      this.createIndex({
        schema: 'machines',
        table: 'machine',
        index: 'machine_ownerId_idx_e2d0c1ef',
        columns: ['ownerId'],
      }),
      this.createIndex({
        schema: 'machines',
        table: 'machine',
        index: 'machine_workspaceId_idx_ba65f874',
        columns: ['workspaceId'],
      }),
      this.createIndex({
        schema: 'machines',
        table: 'pairing_code',
        index: 'pairing_code_ownerId_idx_e2d0c1ef',
        columns: ['ownerId'],
      }),
      this.createIndex({
        schema: 'machines',
        table: 'pairing_code',
        index: 'pairing_code_workspaceId_idx_ba65f874',
        columns: ['workspaceId'],
      }),
      this.addForeignKey({
        schema: 'machines',
        table: 'machine',
        foreignKey: {
          name: 'machine_ownerId_fkey',
          columns: ['ownerId'],
          references: { schema: 'identity', table: 'account', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'machines',
        table: 'machine',
        foreignKey: {
          name: 'machine_workspaceId_fkey',
          columns: ['workspaceId'],
          references: { schema: 'workspaces', table: 'workspace', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'machines',
        table: 'pairing_code',
        foreignKey: {
          name: 'pairing_code_ownerId_fkey',
          columns: ['ownerId'],
          references: { schema: 'identity', table: 'account', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'machines',
        table: 'pairing_code',
        foreignKey: {
          name: 'pairing_code_workspaceId_fkey',
          columns: ['workspaceId'],
          references: { schema: 'workspaces', table: 'workspace', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
