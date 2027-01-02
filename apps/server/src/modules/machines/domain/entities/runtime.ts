import { z } from 'zod';

import {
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
    readonly updateStatus: RuntimeUpdateStatus | null,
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
      props.updateStatus,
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
      z.enum(RuntimeUpdateStatus).nullable().parse(props.updateStatus),
    );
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
      updateStatus,
    );
  }
}
