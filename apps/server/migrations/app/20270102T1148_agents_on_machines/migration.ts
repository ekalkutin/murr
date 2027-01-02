#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/251d83c2d0af904ba42cb7c29fec665455989d71d93e961cdb91bcb1f6a69fd6/contract';
import endContract from '../../snapshots/251d83c2d0af904ba42cb7c29fec665455989d71d93e961cdb91bcb1f6a69fd6/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/e9e17e8459a8308ff79937fbc05396ff1c6b6b3afdd1a16b7653f00b61d05039/contract';
import startContract from '../../snapshots/e9e17e8459a8308ff79937fbc05396ff1c6b6b3afdd1a16b7653f00b61d05039/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, lit, primaryKey } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'agents',
        table: 'agent_deletion',
        columns: [
          col('agentId', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('machineId', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
        ],
        constraints: [primaryKey(['agentId', 'machineId'])],
      }),
      this.addColumn({
        schema: 'agents',
        table: 'agent',
        column: col('folders', 'json', {
          notNull: true,
          default: lit([]),
          codecRef: { codecId: 'pg/json@1' },
        }),
      }),
      this.addColumn({
        schema: 'agents',
        table: 'agent',
        column: col('permissionMode', 'text', {
          notNull: true,
          default: lit('ask'),
          codecRef: { codecId: 'pg/text@1' },
        }),
      }),
      this.createIndex({
        schema: 'agents',
        table: 'agent_deletion',
        index: 'agent_deletion_machineId_idx_285fc70b',
        columns: ['machineId'],
      }),
      this.addForeignKey({
        schema: 'agents',
        table: 'agent_deletion',
        foreignKey: {
          name: 'agent_deletion_machineId_fkey',
          columns: ['machineId'],
          references: { schema: 'machines', table: 'machine', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
