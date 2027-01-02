import {
  AccountId,
  Aggregate,
  SessionId,
} from '../../../../shared/kernel/index.js';
import { ClientName } from '../value-objects/index.js';

type StartProps = Readonly<{
  id?: SessionId;
  accountId: AccountId;
  client: ClientName;
  isNewDevice: boolean;
  startedAt: Date;
  expiresAt: Date;
  /** Если не задано, о более ранних входах не спрашиваем. */
  newDevicesSeenAt?: Date;
}>;

type ReconstituteProps = Readonly<{
  id: string;
  accountId: string;
  browser: string | null;
  system: string | null;
  isNewDevice: boolean;
  createdAt: Date;
  seenAt: Date;
  expiresAt: Date;
  endedAt: Date | null;
  newDevicesSeenAt: Date;
}>;

const SEEN_PRECISION_MS = 5 * 60_000;

/** Вход в аккаунт с одного устройства. */
export class Session extends Aggregate<SessionId> {
  private constructor(
    id: SessionId,
    readonly accountId: AccountId,
    readonly client: ClientName,
    /** Вошли с паролем там, где раньше в аккаунт не входили. */
    readonly isNewDevice: boolean,
    readonly createdAt: Date,
    readonly seenAt: Date,
    readonly expiresAt: Date,
    readonly endedAt: Date | null,
    /** О входах, которые начались позже, это устройство ещё не ответило. */
    readonly newDevicesSeenAt: Date,
  ) {
    super(id);
  }

  public static start(props: StartProps): Session {
    const { startedAt } = props;
    return new Session(
      props.id ?? new SessionId(),
      props.accountId,
      props.client,
      props.isNewDevice,
      startedAt,
      startedAt,
      props.expiresAt,
      null,
      props.newDevicesSeenAt ?? startedAt,
    );
  }

  public static reconstitute(props: ReconstituteProps): Session {
    return new Session(
      new SessionId(props.id),
      new AccountId(props.accountId),
      new ClientName(props.browser, props.system),
      props.isNewDevice,
      props.createdAt,
      props.seenAt,
      props.expiresAt,
      props.endedAt,
      props.newDevicesSeenAt,
    );
  }

  public get isOver(): boolean {
    return this.endedAt !== null || this.expiresAt <= new Date();
  }

  /** Когда вход закончился или закончится сам. */
  public get overAt(): Date {
    return this.endedAt && this.endedAt < this.expiresAt
      ? this.endedAt
      : this.expiresAt;
  }

  public get isSeenLongAgo(): boolean {
    return Date.now() - this.seenAt.getTime() > SEEN_PRECISION_MS;
  }

  /**
   * О тех, кто вошёл раньше и ещё не вышел, спрашиваем, даже если браузер
   * знакомый: познакомиться он мог, пока владельца не было.
   */
  public shouldAskAbout(other: Session): boolean {
    return (
      other.accountId.equals(this.accountId) &&
      !other.id.equals(this.id) &&
      other.createdAt > this.newDevicesSeenAt &&
      other.overAt > this.createdAt &&
      (other.isNewDevice || other.createdAt < this.createdAt)
    );
  }
}
