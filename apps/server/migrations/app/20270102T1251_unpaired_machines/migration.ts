#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/251d83c2d0af904ba42cb7c29fec665455989d71d93e961cdb91bcb1f6a69fd6/contract';
import startContract from '../../snapshots/251d83c2d0af904ba42cb7c29fec665455989d71d93e961cdb91bcb1f6a69fd6/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/2cb49cea9fffb5ab8971830f8e84719360126c4ee4bc7385e25133a5a7ee1b53/contract';
import endContract from '../../snapshots/2cb49cea9fffb5ab8971830f8e84719360126c4ee4bc7385e25133a5a7ee1b53/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  col,
  fn,
  lit,
  primaryKey,
  sql,
} from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'machines',
        table: 'unpaired_machine',
        columns: [
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('publicKey', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('unpairedAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.addColumn({
        schema: 'agents',
        table: 'agent_deletion',
        column: col('folders', 'json', {
          notNull: true,
          default: lit([]),
          codecRef: { codecId: 'pg/json@1' },
        }),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
