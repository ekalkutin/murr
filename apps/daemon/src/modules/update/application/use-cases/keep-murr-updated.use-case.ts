import { Injectable, Logger } from '@nestjs/common';
import {
  BehaviorSubject,
  catchError,
  delayWhen,
  EMPTY,
  exhaustMap,
  filter,
  from,
  merge,
  mergeMap,
  Observable,
  race,
  retry,
  Subject,
  switchMap,
  timer,
  type Subscription,
} from 'rxjs';

import { MachineUpdateStatus } from '@murr/contracts/server/machines';

import { isNewerVersion } from '../../../../shared/is-newer-version.js';
import { MURR_VERSION } from '../../../../shared/murr-version.js';
import { isReleaseVersion, type Release } from '../../domain/index.js';
import { BackgroundUpdate, ReleaseSource } from '../ports/index.js';

const MINUTE_MS = 60_000;
const CHECK_INTERVAL_MS = 6 * 60 * MINUTE_MS;
/** Сразу после загрузки системы сети может ещё не быть. */
const CHECK_RETRY = { count: 5, delay: MINUTE_MS };
/** При несовпадении протокола daemon просит обновление раз в минуту. */
const PAUSE_AFTER_FAILURE_MS = 60 * MINUTE_MS;
/**
 * Дольше не ждём ни ответа на вопрос агента, ни его работы в фоне: после смены
 * протокола сервер daemon не пустит, и ответить будет некому.
 */
const BUSY_LIMIT_MS = 4 * 60 * MINUTE_MS;

type Work = Readonly<{
  /** Есть работа, которую перезапуск оборвал бы. */
  isBusy: Observable<boolean>;
  /** Из неё та, которую не обрываем никогда. */
  isRunning: Observable<boolean>;
}>;

const whenFalse = (state: Observable<boolean>): Observable<boolean> =>
  state.pipe(filter((value) => !value));

@Injectable()
export class KeepMurrUpdatedUseCase {
  public readonly status = new BehaviorSubject<MachineUpdateStatus | null>(
    null,
  );
  private readonly logger = new Logger('Update');
  private readonly requests = new Subject<void>();
  private announcedVersion?: string;
  private failedAt = -Infinity;

  constructor(
    private readonly releases: ReleaseSource,
    private readonly background: BackgroundUpdate,
  ) {}

  /**
   * Обновляет Murr, пока не отменят подписку. Пока daemon занят, ждёт:
   * установщик перезапустил бы его и оборвал работу.
   */
  public start(work: Work, currentVersion = MURR_VERSION): Subscription {
    return merge(timer(0, CHECK_INTERVAL_MS), this.requests)
      .pipe(exhaustMap(() => this.update(work, currentVersion)))
      .subscribe();
  }

  public checkNow(): void {
    this.requests.next();
  }

  private update(work: Work, currentVersion: string): Observable<void> {
    const isPaused = Date.now() - this.failedAt < PAUSE_AFTER_FAILURE_MS;
    if (isPaused || !isReleaseVersion(currentVersion)) return EMPTY;

    return this.latestRelease().pipe(
      filter(({ version }) => isNewerVersion(version, currentVersion)),
      delayWhen(() =>
        race(
          whenFalse(work.isBusy),
          timer(BUSY_LIMIT_MS).pipe(switchMap(() => whenFalse(work.isRunning))),
        ),
      ),
      mergeMap(async ({ version }) => {
        if (this.background.isSupported) await this.updateTo(version);
        else this.announce(version);
      }),
      catchError((error: unknown) => {
        this.logger.warn(error instanceof Error ? error.message : error);
        return EMPTY;
      }),
    );
  }

  /** Отписка прерывает запрос, иначе он не дал бы daemon завершиться. */
  private latestRelease(): Observable<Release> {
    return new Observable<Release>((subscriber) => {
      const stop = new AbortController();
      subscriber.add(() => stop.abort());
      subscriber.add(
        from(this.releases.latest(stop.signal)).subscribe(subscriber),
      );
    }).pipe(retry(CHECK_RETRY));
  }

  private async updateTo(version: string): Promise<void> {
    this.logger.log(`Updating Murr to ${version}`);
    this.status.next(MachineUpdateStatus.Updating);
    try {
      await this.background.run();
    } finally {
      this.failedAt = Date.now();
      this.status.next(MachineUpdateStatus.Failed);
    }
  }

  private announce(version: string): void {
    if (this.announcedVersion === version) return;

    this.announcedVersion = version;
    this.logger.warn(
      `Murr ${version} is available. Run "murr update" and start Murr again.`,
    );
  }
}
