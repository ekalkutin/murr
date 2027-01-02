import { isDeepStrictEqual } from 'node:util';

import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  BehaviorSubject,
  combineLatest,
  distinctUntilChanged,
  exhaustMap,
  map,
  ReplaySubject,
  timer,
  type Observable,
  type Subscription,
} from 'rxjs';

import {
  RuntimeStatus,
  RuntimeUpdateStatus,
  type ReportedRuntimeDto,
  type RuntimeKind,
} from '@murr/contracts/server/machines';

import {
  RUNTIME_DETECTORS,
  type DetectedRuntime,
  type RuntimeDetector,
} from '../ports/index.js';

const CHECK_INTERVAL_MS = 60_000;

type Versions = Partial<Record<RuntimeKind, string | null>>;
type UpdateStatuses = Partial<Record<RuntimeKind, RuntimeUpdateStatus | null>>;

@Injectable()
export class WatchRuntimesUseCase {
  private readonly detected = new ReplaySubject<DetectedRuntime[]>(1);
  private readonly updateStatuses = new BehaviorSubject<UpdateStatuses>({});
  private readonly unreachableVersions: Versions = {};
  /** Сразу присылает последний результат, новый — только если он изменился. */
  public readonly runtimes: Observable<ReportedRuntimeDto[]> = combineLatest([
    this.detected,
    this.updateStatuses,
  ]).pipe(
    map(([detected, updateStatuses]) =>
      detected.map((runtime) => ({
        ...runtime,
        availableVersion: this.reachable(runtime),
        updateStatus: updateStatuses[runtime.kind] ?? null,
      })),
    ),
    distinctUntilChanged((previous, current) =>
      isDeepStrictEqual(previous, current),
    ),
  );
  private readonly logger = new Logger('Runtime');
  private readonly failures = new Map<RuntimeKind, string>();
  private lastCheck: Promise<DetectedRuntime[]> = Promise.resolve([]);

  constructor(
    @Inject(RUNTIME_DETECTORS)
    private readonly detectors: RuntimeDetector[],
  ) {}

  /** Проверяет runtime, пока не отменят подписку. */
  public start(): Subscription {
    return timer(0, CHECK_INTERVAL_MS)
      .pipe(exhaustMap(() => this.check()))
      .subscribe();
  }

  /** Начатую проверку не использует: она могла застать runtime до изменений. */
  public check(): Promise<DetectedRuntime[]> {
    this.lastCheck = this.lastCheck.then(async (previous) => {
      const detected = await Promise.all(
        this.detectors.map((detector) => this.detect(detector)),
      );
      this.forgetFixedFailures(previous, detected);
      this.detected.next(detected);
      return detected;
    });
    return this.lastCheck;
  }

  public updateStatusOf(kind: RuntimeKind): RuntimeUpdateStatus | null {
    return this.updateStatuses.value[kind] ?? null;
  }

  public setUpdateStatus(
    kind: RuntimeKind,
    status: RuntimeUpdateStatus | null,
  ): void {
    this.updateStatuses.next({ ...this.updateStatuses.value, [kind]: status });
  }

  /**
   * Не предлагать эту версию: обновление прошло, но CLI остался на прежней. Так
   * бывает, если он настроен на канал `stable` или поставлен из Homebrew.
   */
  public markUnreachable(kind: RuntimeKind, version: string): void {
    this.unreachableVersions[kind] = version;
  }

  private reachable({ kind, availableVersion }: DetectedRuntime) {
    return availableVersion === this.unreachableVersions[kind]
      ? null
      : availableVersion;
  }

  /** Пользователь мог обновить runtime сам, в терминале. */
  private forgetFixedFailures(
    previous: DetectedRuntime[],
    current: DetectedRuntime[],
  ): void {
    for (const { kind, version } of current) {
      const before = previous.find((runtime) => runtime.kind === kind);
      if (
        before?.version !== version &&
        this.updateStatusOf(kind) === RuntimeUpdateStatus.Failed
      )
        this.setUpdateStatus(kind, null);
    }
  }

  private async detect(detector: RuntimeDetector): Promise<DetectedRuntime> {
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
