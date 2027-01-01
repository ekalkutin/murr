import { Injectable } from '@nestjs/common';

import { EnsureMachinePairedUseCase } from '../../../machine/index.js';
import { SystemService } from '../ports/index.js';

@Injectable()
export class InstallServiceUseCase {
  constructor(
    private readonly ensureMachinePaired: EnsureMachinePairedUseCase,
    private readonly service: SystemService,
  ) {}

  public async execute(): Promise<void> {
    await this.ensureMachinePaired.execute();
    await this.service.install();
  }
}
