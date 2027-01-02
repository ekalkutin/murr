import { Inject, Injectable, Logger } from '@nestjs/common';
import { exhaustMap, timer, type Observable, type Subscription } from 'rxjs';

import {
  RuntimeStatus,
  type ReportedRuntimeDto,
  type RuntimeKind,
} from '@murr/contracts/server/machines';

import {
  RuntimeStates,
  type DetectedRuntime,
} from '../../domain/entities/index.js';
import { RUNTIME_DETECTORS, type RuntimeDetector } from '../ports/index.js';

const CHECK_INTERVAL_MS = 60_000;

@Injectable()
export class WatchRuntimesUseCase {
  private readonly logger = new Logger('Runtime');
  private readonly failures = new Map<RuntimeKind, string>();
  private lastDetection: Promise<unknown> = Promise.resolve();

  constructor(
    @Inject(RUNTIME_DETECTORS)
    private readonly detectors: RuntimeDetector[],
    private readonly states: RuntimeStates,
  ) {}

  public get runtimes(): Observable<ReportedRuntimeDto[]> {
    return this.states.runtimes;
  }

  /** Проверяет runtime, пока не отменят подписку. */
  public start(): Subscription {
    return timer(0, CHECK_INTERVAL_MS)
      .pipe(exhaustMap(() => this.check()))
      .subscribe();
  }

  public async check(): Promise<void> {
    this.states.refresh(await this.detect());
  }

  /** Начатую проверку не использует: она могла застать runtime до изменений. */
  public detect(): Promise<DetectedRuntime[]> {
    const detection = this.lastDetection.then(() =>
      Promise.all(this.detectors.map((detector) => this.detectOne(detector))),
    );
    this.lastDetection = detection;
    return detection;
  }

  private async detectOne(detector: RuntimeDetector): Promise<DetectedRuntime> {
    const { kind } = detector;

    try {
      const runtime = await detector.detect();
      this.failures.delete(kind);
      return runtime;
    } catch (error) {
      this.reportFailure(kind, error);
      return {
        kind,
        status: RuntimeStatus.Failed,
        version: null,
        availableVersion: null,
      };
    }
  }

  private reportFailure(kind: RuntimeKind, error: unknown): void {
    const reason = error instanceof Error ? error.message : String(error);
    if (this.failures.get(kind) === reason) return;

    this.failures.set(kind, reason);
    this.logger.warn(`Could not check ${kind}: ${reason}`);
  }
}
