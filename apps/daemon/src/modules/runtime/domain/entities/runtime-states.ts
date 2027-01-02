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
  /** Неудачная проверка версию не узнаёт, поэтому помним прежнюю. */
  versions: ReadonlyMap<RuntimeKind, string | null>;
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
    versions: new Map(),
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

  /** Обновление уже идёт или ждёт, пока агент закончит. */
  public isUpdateRequested(kind: RuntimeKind): boolean {
    const status = this.state.value.updates.get(kind);
    return (
      status === RuntimeUpdateStatus.Waiting ||
      status === RuntimeUpdateStatus.Updating
    );
  }

  public postponeUpdate(kind: RuntimeKind): void {
    this.setUpdate(kind, RuntimeUpdateStatus.Waiting);
  }

  public startUpdate(kind: RuntimeKind): void {
    this.setUpdate(kind, RuntimeUpdateStatus.Updating);
  }

  public cancelUpdate(kind: RuntimeKind): void {
    this.change({ updates: without(this.state.value.updates, kind) });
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
    this.setUpdate(kind, RuntimeUpdateStatus.Failed, detected);
  }

  /** Забывает о неудаче, если версия сменилась: её обновили в терминале. */
  public refresh(detected: readonly DetectedRuntime[]): void {
    const { versions, updates } = this.state.value;
    const currentVersions = withKnownVersions(versions, detected);
    const isFixed = (kind: RuntimeKind) =>
      versions.get(kind) !== currentVersions.get(kind);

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

  private setUpdate(
    kind: RuntimeKind,
    status: RuntimeUpdateStatus,
    detected = this.state.value.detected,
  ): void {
    this.change({
      detected,
      updates: new Map(this.state.value.updates).set(kind, status),
    });
  }

  private change(changes: Partial<State>): void {
    const state = { ...this.state.value, ...changes };
    this.state.next({
      ...state,
      versions: withKnownVersions(state.versions, state.detected ?? []),
    });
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

const withKnownVersions = (
  versions: State['versions'],
  detected: readonly DetectedRuntime[],
): State['versions'] =>
  new Map([
    ...versions,
    ...detected
      .filter(({ status }) => status !== RuntimeStatus.Failed)
      .map(({ kind, version }) => [kind, version] as const),
  ]);

const without = <Key, Value>(
  values: ReadonlyMap<Key, Value>,
  key: Key,
): ReadonlyMap<Key, Value> =>
  new Map([...values].filter(([known]) => known !== key));
