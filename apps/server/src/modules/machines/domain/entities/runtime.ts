import {
  reportedRuntimeSchema,
  type ReportedRuntimeDto,
  type RuntimeKind,
  type RuntimeStatus,
} from '@murr/contracts/server/machines';

import { Aggregate } from '../../../../shared/kernel/index.js';
import { MachineId, RuntimeId } from '../value-objects/index.js';

type CreateProps = Readonly<{
  machineId: MachineId;
  report: ReportedRuntimeDto;
}>;

type ReconstituteProps = Readonly<{
  id: string;
  machineId: string;
  kind: string;
  status: string;
  version: string | null;
}>;

/** На машине один runtime каждого вида. */
export class Runtime extends Aggregate<RuntimeId> {
  private constructor(
    id: RuntimeId,
    readonly machineId: MachineId,
    readonly kind: RuntimeKind,
    readonly status: RuntimeStatus,
    readonly version: string | null,
  ) {
    super(id);
  }

  public static create({ machineId, report }: CreateProps): Runtime {
    const { kind, status, version } = report;

    return new Runtime(new RuntimeId(), machineId, kind, status, version);
  }

  public static reconstitute(props: ReconstituteProps): Runtime {
    const { kind, status, version } = reportedRuntimeSchema.parse(props);

    return new Runtime(
      new RuntimeId(props.id),
      new MachineId(props.machineId),
      kind,
      status,
      version,
    );
  }

  /** Сохраняет `id`: на него ссылаются агенты. */
  public update({ status, version }: ReportedRuntimeDto): Runtime {
    return new Runtime(this.id, this.machineId, this.kind, status, version);
  }
}
