import { AccountId, SessionId } from '../../../../shared/kernel/index.js';
import { DevicePublicKey } from '../value-objects/index.js';

type Props = Readonly<{
  ownerId: AccountId;
  publicKey: DevicePublicKey;
  sessionId: SessionId | null;
  seenAt: Date;
  revokedAt: Date | null;
}>;

const SEEN_PRECISION_MS = 60 * 60_000;

/** Браузер или Desktop, которому разрешено подключаться к машинам аккаунта. */
export class Device {
  private constructor(private readonly props: Props) {}

  public static authorize(
    ownerId: AccountId,
    publicKey: DevicePublicKey,
    sessionId: SessionId,
  ): Device {
    return new Device({
      ownerId,
      publicKey,
      sessionId,
      seenAt: new Date(),
      revokedAt: null,
    });
  }

  public static reconstitute(row: {
    ownerId: string;
    publicKey: string;
    sessionId: string | null;
    seenAt: Date;
    revokedAt: Date | null;
  }): Device {
    return new Device({
      ownerId: new AccountId(row.ownerId),
      publicKey: new DevicePublicKey(row.publicKey),
      sessionId: row.sessionId ? new SessionId(row.sessionId) : null,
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

  /** Вход, вместе с которым доступ закончится. */
  public get sessionId(): SessionId | null {
    return this.props.sessionId;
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

  public get isSeenLongAgo(): boolean {
    return Date.now() - this.props.seenAt.getTime() > SEEN_PRECISION_MS;
  }

  public belongsTo(sessionId: SessionId): boolean {
    return !!this.props.sessionId?.equals(sessionId);
  }

  public markSeenIn(sessionId: SessionId): Device {
    return new Device({ ...this.props, sessionId, seenAt: new Date() });
  }

  /** Навсегда: чтобы подключиться снова, устройству нужен новый ключ. */
  public revoke(): Device {
    return new Device({ ...this.props, revokedAt: new Date() });
  }
}
