import { AccountId, Aggregate } from '../../../../shared/kernel/index.js';

export interface CreateProps {
  readonly email: string;
  readonly passwordHash: string;
}

export interface ReconstituteProps extends CreateProps {
  readonly id: string;
}

export class Account extends Aggregate<AccountId> {
  private constructor(
    id: AccountId,
    readonly email: string,
    readonly passwordHash: string,
  ) {
    super(id);
  }

  public static create(props: CreateProps): Account {
    return new Account(new AccountId(), props.email, props.passwordHash);
  }

  public static reconstitute(props: ReconstituteProps): Account {
    return new Account(
      new AccountId(props.id),
      props.email,
      props.passwordHash,
    );
  }
}
