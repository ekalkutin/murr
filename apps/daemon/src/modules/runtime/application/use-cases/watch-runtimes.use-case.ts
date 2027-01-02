import { isDeepStrictEqual } from 'node:util';

import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  distinctUntilChanged,
  exhaustMap,
  ReplaySubject,
  timer,
  type Subscription,
} from 'rxjs';

import {
  RuntimeStatus,
  type ReportedRuntimeDto,
  type RuntimeKind,
} from '@murr/contracts/server/machines';

import { RUNTIME_DETECTORS, type RuntimeDetector } from '../ports/index.js';

const CHECK_INTERVAL_MS = 60_000;

@Injectable()
export class WatchRuntimesUseCase {
  /** Помнит последний результат, новый присылает, только если он изменился. */
  public readonly runtimes = new ReplaySubject<ReportedRuntimeDto[]>(1);
  private readonly logger = new Logger('Runtime');
  private readonly failures = new Map<RuntimeKind, string>();

  constructor(
    @Inject(RUNTIME_DETECTORS)
    private readonly detectors: RuntimeDetector[],
  ) {}

  /** Проверяет runtime, пока не отменят подписку. */
  public start(): Subscription {
    return timer(0, CHECK_INTERVAL_MS)
      .pipe(
        exhaustMap(() =>
          Promise.all(this.detectors.map((detector) => this.detect(detector))),
        ),
        distinctUntilChanged((previous, current) =>
          isDeepStrictEqual(previous, current),
        ),
      )
      .subscribe((runtimes) => this.runtimes.next(runtimes));
  }

  private async detect(detector: RuntimeDetector): Promise<ReportedRuntimeDto> {
    const { kind } = detector;

    try {
      const runtime = await detector.detect();
      this.failures.delete(kind);
      return runtime;
    } catch (error) {
      this.reportFailure(kind, error);
      return { kind, status: RuntimeStatus.Failed, version: null };
    }
  }

  private reportFailure(kind: RuntimeKind, error: unknown): void {
    const reason = error instanceof Error ? error.message : String(error);
    if (this.failures.get(kind) === reason) return;

    this.failures.set(kind, reason);
    this.logger.warn(`Could not check ${kind}: ${reason}`);
  }
}
