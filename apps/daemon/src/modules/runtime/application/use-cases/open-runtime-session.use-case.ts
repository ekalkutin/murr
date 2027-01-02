import { Inject, Injectable } from '@nestjs/common';

import type { RuntimeKind } from '@murr/contracts/server/machines';

import {
  RUNTIME_LAUNCHERS,
  type OpenRuntimeSessionOptions,
  type RuntimeLauncher,
  type RuntimeSession,
} from '../ports/index.js';

@Injectable()
export class OpenRuntimeSessionUseCase {
  constructor(
    @Inject(RUNTIME_LAUNCHERS)
    private readonly launchers: RuntimeLauncher[],
  ) {}

  public async execute(
    kind: RuntimeKind,
    options: OpenRuntimeSessionOptions,
  ): Promise<RuntimeSession> {
    const launcher = this.launchers.find((item) => item.kind === kind);
    if (!launcher) throw new Error(`No launcher for ${kind}`);

    return launcher.open(options);
  }
}
