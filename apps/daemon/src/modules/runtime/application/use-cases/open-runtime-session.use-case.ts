import { Inject, Injectable } from '@nestjs/common';
import type { Observable } from 'rxjs';

import {
  RuntimeStatus,
  type RuntimeKind,
} from '@murr/contracts/server/machines';

import { RuntimeNotReadyException } from '../exceptions/index.js';
import {
  RUNTIME_DETECTORS,
  RUNTIME_LAUNCHERS,
  type OpenRuntimeSessionOptions,
  type RuntimeDetector,
  type RuntimeLauncher,
  type RuntimeSession,
} from '../ports/index.js';
import { RuntimeSessions } from '../sessions/index.js';

@Injectable()
export class OpenRuntimeSessionUseCase {
  constructor(
    @Inject(RUNTIME_DETECTORS)
    private readonly detectors: RuntimeDetector[],
    @Inject(RUNTIME_LAUNCHERS)
    private readonly launchers: RuntimeLauncher[],
    private readonly sessions: RuntimeSessions,
  ) {}

  /** Работает ли сейчас хоть один агент. */
  public get isWorking(): Observable<boolean> {
    return this.sessions.isWorking;
  }

  public async execute(
    kind: RuntimeKind,
    options: OpenRuntimeSessionOptions,
  ): Promise<RuntimeSession> {
    const detector = this.detectors.find((item) => item.kind === kind);
    const launcher = this.launchers.find((item) => item.kind === kind);
    if (!detector || !launcher) throw new Error(`Nothing can open ${kind}`);

    return this.sessions.open(kind, async () => {
      // Последняя проверка могла устареть: из runtime выходят и в терминале.
      const status = await this.check(detector);
      if (status !== RuntimeStatus.Ready)
        throw new RuntimeNotReadyException(kind, status);

      return launcher.open(options);
    });
  }

  private async check(detector: RuntimeDetector): Promise<RuntimeStatus> {
    try {
      return (await detector.detect()).status;
    } catch (cause) {
      throw new RuntimeNotReadyException(detector.kind, RuntimeStatus.Failed, {
        cause,
      });
    }
  }
}
