#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/06568c9216f221014f2cc0d652243b3dd5668fa71d96b32451ef7cb4722423d0/contract';
import endContract from '../../snapshots/06568c9216f221014f2cc0d652243b3dd5668fa71d96b32451ef7cb4722423d0/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/b6e22ba8f49fa6e091536543baee3586c45df18814ef4d3b0e863b7f0d13ca41/contract';
import startContract from '../../snapshots/b6e22ba8f49fa6e091536543baee3586c45df18814ef4d3b0e863b7f0d13ca41/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'machines',
        table: 'runtime',
        column: col('updateStatus', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
