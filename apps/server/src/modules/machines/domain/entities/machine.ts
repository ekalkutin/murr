import { machineAuthenticationText } from '@murr/contracts/server/machines';

import {
  AccountId,
  Aggregate,
  WorkspaceId,
} from '../../../../shared/kernel/index.js';
import { MachineId, MachinePublicKey } from '../value-objects/index.js';

type CreateProps = Readonly<{
  workspaceId: WorkspaceId;
  ownerId: AccountId;
  name: string;
  publicKey: string;
}>;

type ReconstituteProps = Readonly<{
  id: string;
  workspaceId: string;
  ownerId: string;
  name: string;
  publicKey: string;
  lastSeenAt: Date | null;
}>;

export class Machine extends Aggregate<MachineId> {
  private constructor(
    id: MachineId,
    readonly workspaceId: WorkspaceId,
    readonly ownerId: AccountId,
    readonly name: string,
    readonly publicKey: MachinePublicKey,
    readonly lastSeenAt: Date | null,
  ) {
    super(id);
  }

  public static create(props: CreateProps): Machine {
    return new Machine(
      new MachineId(),
      props.workspaceId,
      props.ownerId,
      props.name,
      new MachinePublicKey(props.publicKey),
      null,
    );
  }

  public static reconstitute(props: ReconstituteProps): Machine {
    return new Machine(
      new MachineId(props.id),
      new WorkspaceId(props.workspaceId),
      new AccountId(props.ownerId),
      props.name,
      new MachinePublicKey(props.publicKey),
      props.lastSeenAt,
    );
  }

  public isOwnedBy(accountId: AccountId): boolean {
    return this.ownerId.equals(accountId);
  }

  /** Проверяет, что строку `nonce` подписал ключ этой машины. */
  public hasSigned(nonce: string, signature: string): boolean {
    const text = machineAuthenticationText(this.id.value, nonce);

    return this.publicKey.verify(text, signature);
  }
}
