import { Injectable } from '@nestjs/common';

import { MachineNotPaired, PairingStore } from '../../../machine/index.js';
import { SystemService } from '../ports/index.js';

@Injectable()
export class InstallServiceUseCase {
  constructor(
    private readonly pairingStore: PairingStore,
    private readonly service: SystemService,
  ) {}

  public async execute(): Promise<void> {
    if (!(await this.pairingStore.load())) throw new MachineNotPaired();

    await this.service.install();
  }
}
