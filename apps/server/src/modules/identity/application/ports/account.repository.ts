import type { AccountId } from '../../../../shared/kernel/index.js';
import type { Account } from '../../domain/entities/index.js';

export abstract class AccountRepository {
  public abstract save(account: Account): Promise<void>;
  public abstract findById(id: AccountId): Promise<Account | null>;
  public abstract findByEmail(email: string): Promise<Account | null>;
}
