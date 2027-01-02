import type { ChatStore } from './chat-store.js';

/** Второй daemon прервал бы работу первого, поэтому без неё чаты не открыть. */
export type AcquiredLock = Readonly<{ isAcquired: boolean }>;

/** Файл, в котором лежат чаты этой машины. */
export abstract class ChatStorage {
  /** Файл с чатами: его показывают, чтобы человек мог сделать копию. */
  public abstract readonly path: string;
  /**
   * Чаты другой машины удаляет и начинает новые. Если чаты повреждены или не
   * читаются, ничего не меняет и бросает ошибку.
   */
  public abstract open(machineId: string, lock: AcquiredLock): ChatStore;
  /** Удаляет всё, даже если чаты нельзя открыть. Сначала закройте их. */
  public abstract delete(lock: AcquiredLock): void;
}
