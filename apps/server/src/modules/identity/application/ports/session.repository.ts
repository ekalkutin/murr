import type { AccountId, SessionId } from '../../../../shared/kernel/index.js';
import type { Session } from '../../domain/entities/index.js';

/** Меняет по одному полю: продление не должно вернуть законченный вход. */
export abstract class SessionRepository {
  /**
   * До конца транзакции только она может закончить все входы аккаунта или начать
   * новый. Время начала и конца берите уже после этого.
   */
  public abstract lockByAccount(accountId: AccountId): Promise<void>;
  /** Если такой вход уже есть, он остаётся прежним. */
  public abstract add(session: Session): Promise<void>;
  public abstract markSeen(id: SessionId, seenAt: Date): Promise<void>;
  public abstract extend(id: SessionId, expiresAt: Date): Promise<void>;
  public abstract end(id: SessionId, endedAt: Date): Promise<void>;
  public abstract confirmNewDevices(id: SessionId, until: Date): Promise<void>;
  public abstract findById(id: SessionId): Promise<Session | null>;
  /** Сначала ранние. */
  public abstract findSince(
    accountId: AccountId,
    time: Date,
  ): Promise<Session[]>;
  public abstract findExpired(): Promise<Session[]>;
  public abstract delete(id: SessionId): Promise<void>;
}
