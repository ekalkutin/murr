import { AccountId } from '../../../../shared/kernel/index.js';
import { DevicePublicKey } from '../value-objects/index.js';

type Props = Readonly<{
  ownerId: AccountId;
  publicKey: DevicePublicKey;
  seenAt: Date;
  revokedAt: Date | null;
}>;

/** Браузер или Desktop, которому разрешено подключаться к машинам аккаунта. */
export class Device {
  private constructor(private readonly props: Props) {}

  public static authorize(
    ownerId: AccountId,
    publicKey: DevicePublicKey,
  ): Device {
    return new Device({
      ownerId,
      publicKey,
      seenAt: new Date(),
      revokedAt: null,
    });
  }

  public static reconstitute(row: {
    ownerId: string;
    publicKey: string;
    seenAt: Date;
    revokedAt: Date | null;
  }): Device {
    return new Device({
      ownerId: new AccountId(row.ownerId),
      publicKey: new DevicePublicKey(row.publicKey),
      seenAt: row.seenAt,
      revokedAt: row.revokedAt,
    });
  }

  public get id(): string {
    return this.props.publicKey.deviceId;
  }

  public get ownerId(): AccountId {
    return this.props.ownerId;
  }

  public get publicKey(): DevicePublicKey {
    return this.props.publicKey;
  }

  public get seenAt(): Date {
    return this.props.seenAt;
  }

  public get revokedAt(): Date | null {
    return this.props.revokedAt;
  }

  public get isRevoked(): boolean {
    return this.props.revokedAt !== null;
  }

  public isOwnedBy(accountId: AccountId): boolean {
    return this.props.ownerId.equals(accountId);
  }

  public markSeen(): Device {
    return new Device({ ...this.props, seenAt: new Date() });
  }

  /** Навсегда: чтобы подключиться снова, устройству нужен новый ключ. */
  public revoke(): Device {
    return new Device({ ...this.props, revokedAt: new Date() });
  }
}
