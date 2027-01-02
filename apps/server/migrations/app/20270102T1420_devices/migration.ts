#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/c3e229db4d6cc526af35c9917b5f5fbcec8c856d46190b08740c2dfd698b34c6/contract';
import startContract from '../../snapshots/c3e229db4d6cc526af35c9917b5f5fbcec8c856d46190b08740c2dfd698b34c6/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/f9de8f32baeaaf37084be77b9ad63f05e5106af2afb9fbacaae2dd33068f2242/contract';
import endContract from '../../snapshots/f9de8f32baeaaf37084be77b9ad63f05e5106af2afb9fbacaae2dd33068f2242/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, primaryKey } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createSchema({ schema: 'links' }),
      this.createTable({
        schema: 'links',
        table: 'device',
        columns: [
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('ownerId', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('publicKey', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('revokedAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('seenAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createIndex({
        schema: 'links',
        table: 'device',
        index: 'device_ownerId_idx_e2d0c1ef',
        columns: ['ownerId'],
      }),
      this.addForeignKey({
        schema: 'links',
        table: 'device',
        foreignKey: {
          name: 'device_ownerId_fkey',
          columns: ['ownerId'],
          references: { schema: 'identity', table: 'account', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
