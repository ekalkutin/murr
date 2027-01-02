#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/44a2e87f74381e6ce19309e8bccade1722150dc57c2ceba95ea64cd6e56cf6d4/contract';
import startContract from '../../snapshots/44a2e87f74381e6ce19309e8bccade1722150dc57c2ceba95ea64cd6e56cf6d4/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/b6e22ba8f49fa6e091536543baee3586c45df18814ef4d3b0e863b7f0d13ca41/contract';
import endContract from '../../snapshots/b6e22ba8f49fa6e091536543baee3586c45df18814ef4d3b0e863b7f0d13ca41/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, fn, primaryKey, sql } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createSchema({ schema: 'agents' }),
      this.createTable({
        schema: 'agents',
        table: 'agent',
        columns: [
          col('avatar', 'json', { notNull: true, codecRef: { codecId: 'pg/json@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('description', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('instructions', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('nameKey', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('ownerId', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('runtimeId', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'agents',
        table: 'avatar_image',
        columns: [
          col('agentId', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('bytes', 'bytea', { notNull: true, codecRef: { codecId: 'pg/bytea@1' } }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.addUnique({
        schema: 'agents',
        table: 'agent',
        constraint: 'agent_ownerId_nameKey_key',
        columns: ['ownerId', 'nameKey'],
      }),
      this.addUnique({
        schema: 'agents',
        table: 'avatar_image',
        constraint: 'avatar_image_agentId_key',
        columns: ['agentId'],
      }),
      this.createIndex({
        schema: 'agents',
        table: 'agent',
        index: 'agent_ownerId_idx_e2d0c1ef',
        columns: ['ownerId'],
      }),
      this.createIndex({
        schema: 'agents',
        table: 'agent',
        index: 'agent_runtimeId_idx_dd339145',
        columns: ['runtimeId'],
      }),
      this.addForeignKey({
        schema: 'agents',
        table: 'agent',
        foreignKey: {
          name: 'agent_ownerId_fkey',
          columns: ['ownerId'],
          references: { schema: 'identity', table: 'account', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'agents',
        table: 'agent',
        foreignKey: {
          name: 'agent_runtimeId_fkey',
          columns: ['runtimeId'],
          references: { schema: 'machines', table: 'runtime', columns: ['id'] },
          onDelete: 'setNull',
        },
      }),
      this.addForeignKey({
        schema: 'agents',
        table: 'avatar_image',
        foreignKey: {
          name: 'avatar_image_agentId_fkey',
          columns: ['agentId'],
          references: { schema: 'agents', table: 'agent', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
