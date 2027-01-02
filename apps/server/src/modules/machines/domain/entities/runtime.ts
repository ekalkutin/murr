import { z } from 'zod';

import {
  RUNTIME_UPDATE_LIMIT_MS,
  RuntimeKind,
  RuntimeStatus,
  RuntimeUpdateStatus,
} from '@murr/contracts/server/machines';

import { Aggregate, RuntimeId } from '../../../../shared/kernel/index.js';
import { MachineId } from '../value-objects/index.js';

type CreateProps = Readonly<{
  machineId: MachineId;
  kind: RuntimeKind;
  status: RuntimeStatus;
  version: string | null;
  availableVersion: string | null;
  updateStatus: RuntimeUpdateStatus | null;
}>;

type UpdateProps = Readonly<{
  status: RuntimeStatus;
  version: string | null;
  availableVersion: string | null;
  updateStatus: RuntimeUpdateStatus | null;
}>;

type ReconstituteProps = Readonly<{
  id: string;
  machineId: string;
  kind: string;
  status: string;
  version: string | null;
  availableVersion: string | null;
  updateStatus: string | null;
  updateReportedAt: Date | null;
}>;

type ReportedUpdate = Readonly<{
  status: RuntimeUpdateStatus;
  reportedAt: Date;
}>;

/** На машине один runtime каждого вида. */
export class Runtime extends Aggregate<RuntimeId> {
  private constructor(
    id: RuntimeId,
    readonly machineId: MachineId,
    readonly kind: RuntimeKind,
    readonly status: RuntimeStatus,
    readonly version: string | null,
    readonly availableVersion: string | null,
    private readonly reportedUpdate: ReportedUpdate | null,
  ) {
    super(id);
  }

  public static create(props: CreateProps): Runtime {
    return new Runtime(
      new RuntimeId(),
      props.machineId,
      props.kind,
      props.status,
      props.version,
      props.availableVersion,
      reportNow(props.updateStatus),
    );
  }

  public static reconstitute(props: ReconstituteProps): Runtime {
    return new Runtime(
      new RuntimeId(props.id),
      new MachineId(props.machineId),
      z.enum(RuntimeKind).parse(props.kind),
      z.enum(RuntimeStatus).parse(props.status),
      props.version,
      props.availableVersion,
      restoreUpdate(props),
    );
  }

  /** Машину могли выключить посреди обновления, или до неё не дошла команда. */
  public get updateStatus(): RuntimeUpdateStatus | null {
    if (!this.reportedUpdate) return null;

    const { status, reportedAt } = this.reportedUpdate;
    const isInterrupted =
      status === RuntimeUpdateStatus.Updating &&
      Date.now() - reportedAt.getTime() > RUNTIME_UPDATE_LIMIT_MS;

    return isInterrupted ? null : status;
  }

  public get updateReportedAt(): Date | null {
    return this.reportedUpdate?.reportedAt ?? null;
  }

  /**
   * Ожидание не трогает: машина о нём уже сообщила и на повторную просьбу не
   * ответит.
   */
  public requestUpdate(): Runtime {
    if (this.updateStatus === RuntimeUpdateStatus.Waiting) return this;

    return this.update({
      status: this.status,
      version: this.version,
      availableVersion: this.availableVersion,
      updateStatus: RuntimeUpdateStatus.Updating,
    });
  }

  /** Отменить можно только ожидание: начатое обновление машина закончит. */
  public cancelUpdate(): Runtime {
    if (this.updateStatus !== RuntimeUpdateStatus.Waiting) return this;

    return this.update({
      status: this.status,
      version: this.version,
      availableVersion: this.availableVersion,
      updateStatus: null,
    });
  }

  /** Сохраняет `id`: на него ссылаются агенты. */
  public update({
    status,
    version,
    availableVersion,
    updateStatus,
  }: UpdateProps): Runtime {
    return new Runtime(
      this.id,
      this.machineId,
      this.kind,
      status,
      version,
      availableVersion,
      reportNow(updateStatus),
    );
  }
}

const reportNow = (status: RuntimeUpdateStatus | null): ReportedUpdate | null =>
  status && { status, reportedAt: new Date() };

const restoreUpdate = ({
  updateStatus,
  updateReportedAt,
}: ReconstituteProps): ReportedUpdate | null => {
  const status = z.enum(RuntimeUpdateStatus).nullable().parse(updateStatus);

  return status && updateReportedAt
    ? { status, reportedAt: updateReportedAt }
    : null;
};
