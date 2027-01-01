import { Injectable } from '@nestjs/common';

import { MachineNotPaired } from '../exceptions/index.js';
import { PairingStore } from '../ports/index.js';

@Injectable()
export class EnsureMachinePairedUseCase {
  constructor(private readonly pairingStore: PairingStore) {}

  public async execute(): Promise<void> {
    if (!(await this.pairingStore.load())) throw new MachineNotPaired();
  }
}
