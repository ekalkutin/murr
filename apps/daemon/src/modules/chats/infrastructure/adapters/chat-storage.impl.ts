import { Logger } from '@nestjs/common';

import {
  ChatStorage,
  type AcquiredLock,
  type ChatStore,
} from '../../application/ports/index.js';
import { ChatStoreImpl } from '../persistence/chat-store.impl.js';
import { ChatsOfAnotherMachine } from '../persistence/chats-database.exceptions.js';
import { deleteDatabase, openDatabase } from '../persistence/open-database.js';

export class ChatStorageImpl extends ChatStorage {
  private readonly logger = new Logger('Chats');

  constructor(public override readonly path: string) {
    super();
  }

  public override open(machineId: string, lock: AcquiredLock): ChatStore {
    const options = { path: this.path, machineId, lock };
    try {
      return new ChatStoreImpl(openDatabase(options));
    } catch (error) {
      // Эту ошибку вызывает только прочитанный и точно другой номер машины.
      if (!(error instanceof ChatsOfAnotherMachine)) throw error;

      this.logger.warn(
        `Deleting the chats in ${this.path}: they belong to machine ${error.machineId}, and this one is ${machineId}`,
      );
      deleteDatabase(this.path, lock);
      return new ChatStoreImpl(openDatabase(options));
    }
  }

  public override delete(lock: AcquiredLock): void {
    deleteDatabase(this.path, lock);
  }
}
