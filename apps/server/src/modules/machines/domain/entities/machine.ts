import {
  MACHINE_UPDATE_LIMIT_MS,
  MachineUpdateStatus,
} from '@murr/contracts/server/machines';

import { AccountId, Aggregate } from '../../../../shared/kernel/index.js';
import { MachineId, MachinePublicKey } from '../value-objects/index.js';

type CreateProps = Readonly<{
  ownerId: AccountId;
  name: string;
  publicKey: string;
}>;

type ReconstituteProps = Readonly<{
  id: string;
  ownerId: string;
  name: string;
  publicKey: string;
  lastSeenAt: Date | null;
  version: string | null;
  updateStatus: string | null;
  updateReportedAt: Date | null;
}>;

type ReportedUpdate = Readonly<{
  status: MachineUpdateStatus;
  reportedAt: Date;
}>;

export class Machine extends Aggregate<MachineId> {
  private constructor(
    id: MachineId,
    readonly ownerId: AccountId,
    readonly name: string,
    readonly publicKey: MachinePublicKey,
    readonly lastSeenAt: Date | null,
    readonly version: string | null,
    private readonly update: ReportedUpdate | null,
  ) {
    super(id);
  }

  public static create(props: CreateProps): Machine {
    return new Machine(
      new MachineId(),
      props.ownerId,
      props.name,
      new MachinePublicKey(props.publicKey),
      null,
      null,
      null,
    );
  }

  /** Машина, которую сервер забыл, с её прежними номером и ключом. */
  public static restore(
    id: MachineId,
    ownerId: AccountId,
    name: string,
    publicKey: MachinePublicKey,
  ): Machine {
    return new Machine(id, ownerId, name, publicKey, null, null, null);
  }

  public static reconstitute(props: ReconstituteProps): Machine {
    return new Machine(
      new MachineId(props.id),
      new AccountId(props.ownerId),
      props.name,
      new MachinePublicKey(props.publicKey),
      props.lastSeenAt,
      props.version,
      restoreUpdate(props),
    );
  }

  /** Машину могли выключить посреди обновления, и о его конце она не сообщит. */
  public get updateStatus(): MachineUpdateStatus | null {
    if (!this.update) return null;

    const { status, reportedAt } = this.update;
    const isInterrupted =
      status === MachineUpdateStatus.Updating &&
      Date.now() - reportedAt.getTime() > MACHINE_UPDATE_LIMIT_MS;

    return isInterrupted ? null : status;
  }

  public isOwnedBy(accountId: AccountId): boolean {
    return this.ownerId.equals(accountId);
  }

  /** Проверяет, что строку `nonce` подписал ключ этой машины. */
  public hasSigned(nonce: string, signature: string): boolean {
    return this.publicKey.hasAuthenticated(this.id, nonce, signature);
  }
}

const restoreUpdate = ({
  updateStatus,
  updateReportedAt,
}: ReconstituteProps): ReportedUpdate | null => {
  const status = Object.values(MachineUpdateStatus).find(
    (known) => known === updateStatus,
  );

  return status && updateReportedAt
    ? { status, reportedAt: updateReportedAt }
    : null;
};
