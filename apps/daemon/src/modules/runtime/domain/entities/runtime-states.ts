import { isDeepStrictEqual } from 'node:util';

import {
  BehaviorSubject,
  distinctUntilChanged,
  filter,
  map,
  type Observable,
} from 'rxjs';

import {
  RuntimeStatus,
  RuntimeUpdateStatus,
  type ReportedRuntimeDto,
  type RuntimeKind,
} from '@murr/contracts/server/machines';

/** Об обновлении знает не он, а тот, кто его запускает. */
export type DetectedRuntime = Omit<ReportedRuntimeDto, 'updateStatus'>;

type State = Readonly<{
  /** `null`, пока не закончилась первая проверка. */
  detected: readonly DetectedRuntime[] | null;
  updates: ReadonlyMap<RuntimeKind, RuntimeUpdateStatus>;
  /** Версии, которые обновление не приносит. */
  unreachableVersions: ReadonlyMap<RuntimeKind, string>;
}>;

/** С таким статусом runtime остаётся, только если обновление не помогло. */
const UNUSABLE_STATUSES: RuntimeStatus[] = [
  RuntimeStatus.NotInstalled,
  RuntimeStatus.Outdated,
  RuntimeStatus.Failed,
];

/** Что известно о runtime этой машины и как идут их обновления. */
export class RuntimeStates {
  private readonly state = new BehaviorSubject<State>({
    detected: null,
    updates: new Map(),
    unreachableVersions: new Map(),
  });
  /** Сразу присылает последний список, новый — только если он изменился. */
  public readonly runtimes: Observable<ReportedRuntimeDto[]> = this.state.pipe(
    map(toReport),
    filter((report) => report !== null),
    distinctUntilChanged((previous, current) =>
      isDeepStrictEqual(previous, current),
    ),
  );

  public readonly isUpdating: Observable<boolean> = this.state.pipe(
    map(({ updates }) =>
      [...updates.values()].includes(RuntimeUpdateStatus.Updating),
    ),
    distinctUntilChanged(),
  );

  /** Возвращает `false`, если этот runtime уже обновляется. */
  public startUpdate(kind: RuntimeKind): boolean {
    const { updates } = this.state.value;
    if (updates.get(kind) === RuntimeUpdateStatus.Updating) return false;

    this.change({
      updates: new Map(updates).set(kind, RuntimeUpdateStatus.Updating),
    });
    return true;
  }

  /**
   * Принимает проверку, начатую после обновления, и возвращает `false`, если
   * оно не помогло. Новая версия и конец обновления видны одновременно.
   */
  public finishUpdate(
    kind: RuntimeKind,
    detected: readonly DetectedRuntime[],
  ): boolean {
    const runtime = detected.find((known) => known.kind === kind);
    if (!runtime || UNUSABLE_STATUSES.includes(runtime.status)) {
      this.failUpdate(kind, detected);
      return false;
    }

    const { updates, unreachableVersions } = this.state.value;
    const { availableVersion } = runtime;
    this.change({
      detected,
      updates: without(updates, kind),
      // Обновление прошло, но CLI остался на прежней версии. Так бывает, если
      // он настроен на канал `stable` или поставлен из Homebrew.
      unreachableVersions: availableVersion
        ? new Map(unreachableVersions).set(kind, availableVersion)
        : unreachableVersions,
    });
    return true;
  }

  public failUpdate(
    kind: RuntimeKind,
    detected = this.state.value.detected,
  ): void {
    const { updates } = this.state.value;
    this.change({
      detected,
      updates: new Map(updates).set(kind, RuntimeUpdateStatus.Failed),
    });
  }

  /** Забывает о неудаче, если версия сменилась: её обновили в терминале. */
  public refresh(detected: readonly DetectedRuntime[]): void {
    const { detected: previous, updates } = this.state.value;
    const isFixed = (kind: RuntimeKind) =>
      versionOf(previous, kind) !== versionOf(detected, kind);

    this.change({
      detected,
      updates: new Map(
        [...updates].filter(
          ([kind, status]) =>
            status !== RuntimeUpdateStatus.Failed || !isFixed(kind),
        ),
      ),
    });
  }

  private change(changes: Partial<State>): void {
    this.state.next({ ...this.state.value, ...changes });
  }
}

const toReport = ({
  detected,
  updates,
  unreachableVersions,
}: State): ReportedRuntimeDto[] | null =>
  detected?.map((runtime) => {
    const { kind, availableVersion } = runtime;
    return {
      ...runtime,
      availableVersion:
        availableVersion === unreachableVersions.get(kind)
          ? null
          : availableVersion,
      updateStatus: updates.get(kind) ?? null,
    };
  }) ?? null;

const versionOf = (
  runtimes: readonly DetectedRuntime[] | null,
  kind: RuntimeKind,
) => runtimes?.find((runtime) => runtime.kind === kind)?.version;

const without = <Key, Value>(
  values: ReadonlyMap<Key, Value>,
  key: Key,
): ReadonlyMap<Key, Value> =>
  new Map([...values].filter(([known]) => known !== key));
