#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/bafa9ac72ee21957b3e4583a31e9a7dafda7d02a2368d038cb8f553428cca684/contract';
import endContract from '../../snapshots/bafa9ac72ee21957b3e4583a31e9a7dafda7d02a2368d038cb8f553428cca684/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/f9de8f32baeaaf37084be77b9ad63f05e5106af2afb9fbacaae2dd33068f2242/contract';
import startContract from '../../snapshots/f9de8f32baeaaf37084be77b9ad63f05e5106af2afb9fbacaae2dd33068f2242/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, primaryKey } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'identity',
        table: 'session',
        columns: [
          col('accountId', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('browser', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('endedAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('expiresAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('isNewDevice', 'bool', { notNull: true, codecRef: { codecId: 'pg/bool@1' } }),
          col('newDevicesSeenAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('seenAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('system', 'text', { codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.addColumn({
        schema: 'identity',
        table: 'account',
        column: col('sessionsValidFrom', 'timestamptz(3)', {
          codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
        }),
      }),
      this.addColumn({
        schema: 'links',
        table: 'device',
        column: col('sessionId', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
      }),
      this.createIndex({
        schema: 'identity',
        table: 'session',
        index: 'session_accountId_idx_cbfb3085',
        columns: ['accountId'],
      }),
      this.createIndex({
        schema: 'identity',
        table: 'session',
        index: 'session_expiresAt_idx_6b6b8c10',
        columns: ['expiresAt'],
      }),
      this.createIndex({
        schema: 'links',
        table: 'device',
        index: 'device_sessionId_idx_29f415d4',
        columns: ['sessionId'],
      }),
      this.addForeignKey({
        schema: 'identity',
        table: 'session',
        foreignKey: {
          name: 'session_accountId_fkey',
          columns: ['accountId'],
          references: { schema: 'identity', table: 'account', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'links',
        table: 'device',
        foreignKey: {
          name: 'device_sessionId_fkey',
          columns: ['sessionId'],
          references: { schema: 'identity', table: 'session', columns: ['id'] },
          onDelete: 'setNull',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
