#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/80217303b863cf0d93c70d5665f505ff0184b8cfbe8a23afac9aac8b7ee672fa/contract';
import startContract from '../../snapshots/80217303b863cf0d93c70d5665f505ff0184b8cfbe8a23afac9aac8b7ee672fa/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/b38dc0ba4a458cf0586448b6fdddfb99bb57d03db00d249c6b6c632458021351/contract';
import endContract from '../../snapshots/b38dc0ba4a458cf0586448b6fdddfb99bb57d03db00d249c6b6c632458021351/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'machines',
        table: 'machine',
        column: col('updateReportedAt', 'timestamptz(3)', {
          codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
        }),
      }),
      this.addColumn({
        schema: 'machines',
        table: 'machine',
        column: col('updateStatus', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.addColumn({
        schema: 'machines',
        table: 'machine',
        column: col('version', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
