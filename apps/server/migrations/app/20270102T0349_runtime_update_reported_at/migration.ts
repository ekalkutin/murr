#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/a64ec37289a5274ebc5cc50530577d0d7bec1a7a67d2154bc01cc451e7b8e250/contract';
import startContract from '../../snapshots/a64ec37289a5274ebc5cc50530577d0d7bec1a7a67d2154bc01cc451e7b8e250/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/e9e17e8459a8308ff79937fbc05396ff1c6b6b3afdd1a16b7653f00b61d05039/contract';
import endContract from '../../snapshots/e9e17e8459a8308ff79937fbc05396ff1c6b6b3afdd1a16b7653f00b61d05039/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'machines',
        table: 'runtime',
        column: col('updateReportedAt', 'timestamptz(3)', {
          codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
        }),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
