#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/2cb49cea9fffb5ab8971830f8e84719360126c4ee4bc7385e25133a5a7ee1b53/contract';
import startContract from '../../snapshots/2cb49cea9fffb5ab8971830f8e84719360126c4ee4bc7385e25133a5a7ee1b53/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/c3e229db4d6cc526af35c9917b5f5fbcec8c856d46190b08740c2dfd698b34c6/contract';
import endContract from '../../snapshots/c3e229db4d6cc526af35c9917b5f5fbcec8c856d46190b08740c2dfd698b34c6/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, lit, primaryKey } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.dropTable({ schema: 'agents', table: 'agent_deletion' }),
      this.createTable({
        schema: 'agents',
        table: 'deleted_agent',
        columns: [
          col('folders', 'json', {
            notNull: true,
            default: lit([]),
            codecRef: { codecId: 'pg/json@1' },
          }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('ownerId', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'agents',
        table: 'deletion_confirmation',
        columns: [
          col('agentId', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('machineId', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
        ],
        constraints: [primaryKey(['agentId', 'machineId'])],
      }),
      this.createIndex({
        schema: 'agents',
        table: 'deleted_agent',
        index: 'deleted_agent_ownerId_idx_e2d0c1ef',
        columns: ['ownerId'],
      }),
      this.createIndex({
        schema: 'agents',
        table: 'deletion_confirmation',
        index: 'deletion_confirmation_agentId_idx_8d0ba4f0',
        columns: ['agentId'],
      }),
      this.createIndex({
        schema: 'agents',
        table: 'deletion_confirmation',
        index: 'deletion_confirmation_machineId_idx_285fc70b',
        columns: ['machineId'],
      }),
      this.addForeignKey({
        schema: 'agents',
        table: 'deleted_agent',
        foreignKey: {
          name: 'deleted_agent_ownerId_fkey',
          columns: ['ownerId'],
          references: { schema: 'identity', table: 'account', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'agents',
        table: 'deletion_confirmation',
        foreignKey: {
          name: 'deletion_confirmation_agentId_fkey',
          columns: ['agentId'],
          references: { schema: 'agents', table: 'deleted_agent', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'agents',
        table: 'deletion_confirmation',
        foreignKey: {
          name: 'deletion_confirmation_machineId_fkey',
          columns: ['machineId'],
          references: { schema: 'machines', table: 'machine', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
