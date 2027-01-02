#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/06568c9216f221014f2cc0d652243b3dd5668fa71d96b32451ef7cb4722423d0/contract';
import startContract from '../../snapshots/06568c9216f221014f2cc0d652243b3dd5668fa71d96b32451ef7cb4722423d0/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/a64ec37289a5274ebc5cc50530577d0d7bec1a7a67d2154bc01cc451e7b8e250/contract';
import endContract from '../../snapshots/a64ec37289a5274ebc5cc50530577d0d7bec1a7a67d2154bc01cc451e7b8e250/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'machines',
        table: 'runtime',
        column: col('availableVersion', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
