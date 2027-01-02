import { AccountId, Aggregate } from '../../../../shared/kernel/index.js';
import { Email } from '../value-objects/index.js';

type CreateProps = Readonly<{
  email: Email;
  passwordHash: string;
}>;

type ReconstituteProps = Readonly<{
  id: string;
  email: string;
  passwordHash: string;
  sessionsValidFrom: Date | null;
}>;

export class Account extends Aggregate<AccountId> {
  private constructor(
    id: AccountId,
    readonly email: Email,
    readonly passwordHash: string,
    /** Более ранние входы закончились. */
    readonly sessionsValidFrom: Date | null,
  ) {
    super(id);
  }

  public static create(props: CreateProps): Account {
    return new Account(new AccountId(), props.email, props.passwordHash, null);
  }

  public static reconstitute(props: ReconstituteProps): Account {
    return new Account(
      new AccountId(props.id),
      new Email(props.email),
      props.passwordHash,
      props.sessionsValidFrom,
    );
  }

  public accepts(signedInAt: Date): boolean {
    return !this.sessionsValidFrom || signedInAt >= this.sessionsValidFrom;
  }
}
