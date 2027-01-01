import { Injectable } from '@nestjs/common';

import { SystemService } from '../ports/index.js';

@Injectable()
export class UninstallServiceUseCase {
  constructor(private readonly service: SystemService) {}

  public async execute(): Promise<void> {
    await this.service.uninstall();
  }
}
