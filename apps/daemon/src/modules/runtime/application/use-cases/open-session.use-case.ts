import { Inject, Injectable } from '@nestjs/common';

import type { RuntimeKind } from '@murr/contracts/server/machines';

import { RuntimeNotInstalledException } from '../exceptions/index.js';
import {
  RUNTIME_LAUNCHERS,
  type OpenSessionOptions,
  type RuntimeLauncher,
  type RuntimeSession,
} from '../ports/index.js';

@Injectable()
export class OpenSessionUseCase {
  constructor(
    @Inject(RUNTIME_LAUNCHERS)
    private readonly launchers: RuntimeLauncher[],
  ) {}

  public async execute(
    kind: RuntimeKind,
    options: OpenSessionOptions,
  ): Promise<RuntimeSession> {
    const launcher = this.launchers.find((item) => item.kind === kind);
    if (!launcher) throw new RuntimeNotInstalledException(kind);

    return launcher.open(options);
  }
}
