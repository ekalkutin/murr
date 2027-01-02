#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/44a2e87f74381e6ce19309e8bccade1722150dc57c2ceba95ea64cd6e56cf6d4/contract';
import endContract from '../../snapshots/44a2e87f74381e6ce19309e8bccade1722150dc57c2ceba95ea64cd6e56cf6d4/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/b38dc0ba4a458cf0586448b6fdddfb99bb57d03db00d249c6b6c632458021351/contract';
import startContract from '../../snapshots/b38dc0ba4a458cf0586448b6fdddfb99bb57d03db00d249c6b6c632458021351/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, primaryKey } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'machines',
        table: 'runtime',
        columns: [
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('kind', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('machineId', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('status', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('version', 'text', { codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.addUnique({
        schema: 'machines',
        table: 'runtime',
        constraint: 'runtime_machineId_kind_key',
        columns: ['machineId', 'kind'],
      }),
      this.createIndex({
        schema: 'machines',
        table: 'runtime',
        index: 'runtime_machineId_idx_285fc70b',
        columns: ['machineId'],
      }),
      this.addForeignKey({
        schema: 'machines',
        table: 'runtime',
        foreignKey: {
          name: 'runtime_machineId_fkey',
          columns: ['machineId'],
          references: { schema: 'machines', table: 'machine', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
