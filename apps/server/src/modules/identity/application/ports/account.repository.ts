import type { AccountId } from '../../../../shared/kernel/index.js';
import type { Account } from '../../domain/entities/index.js';
import type { Email } from '../../domain/value-objects/index.js';

export abstract class AccountRepository {
  public abstract save(account: Account): Promise<void>;
  /** Заканчивает все входы, которые начались раньше. */
  public abstract endSessionsBefore(id: AccountId, time: Date): Promise<void>;
  public abstract findById(id: AccountId): Promise<Account | null>;
  public abstract findByEmail(email: Email): Promise<Account | null>;
}
