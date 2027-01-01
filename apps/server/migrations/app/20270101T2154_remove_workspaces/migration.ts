#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/80217303b863cf0d93c70d5665f505ff0184b8cfbe8a23afac9aac8b7ee672fa/contract';
import endContract from '../../snapshots/80217303b863cf0d93c70d5665f505ff0184b8cfbe8a23afac9aac8b7ee672fa/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/b8155b42002e7052e029365069e87cec935c5f4787970d22e73db203fa7ed9b8/contract';
import startContract from '../../snapshots/b8155b42002e7052e029365069e87cec935c5f4787970d22e73db203fa7ed9b8/contract.json' with { type: 'json' };
import { Migration, MigrationCLI } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.dropConstraint({
        schema: 'machines',
        table: 'machine',
        constraint: 'machine_workspaceId_fkey',
        kind: 'foreignKey',
      }),
      this.dropConstraint({
        schema: 'machines',
        table: 'pairing_code',
        constraint: 'pairing_code_workspaceId_fkey',
        kind: 'foreignKey',
      }),
      this.dropIndex({
        schema: 'machines',
        table: 'machine',
        index: 'machine_workspaceId_idx_ba65f874',
      }),
      this.dropColumn({ schema: 'machines', table: 'machine', column: 'workspaceId' }),
      this.dropIndex({
        schema: 'machines',
        table: 'pairing_code',
        index: 'pairing_code_workspaceId_idx_ba65f874',
      }),
      this.dropColumn({ schema: 'machines', table: 'pairing_code', column: 'workspaceId' }),
      this.dropTable({ schema: 'workspaces', table: 'member' }),
      this.dropTable({ schema: 'workspaces', table: 'workspace' }),
      this.dropSchema({ schema: 'workspaces' }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
