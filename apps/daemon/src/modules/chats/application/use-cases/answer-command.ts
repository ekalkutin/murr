import type { Logger } from '@nestjs/common';

import {
  ChatEvent,
  ChatsErrorCode,
  type ChatCommandDto,
  type ChatEventDto,
} from '@murr/contracts/daemon/chats';

import { CommandRejected } from '../exceptions/index.js';

/** Отказ — тоже ответ клиенту. */
export const answerCommand = async (
  { id: commandId, command }: ChatCommandDto,
  answer: () => Promise<ChatEventDto>,
  logger: Logger,
): Promise<ChatEventDto> => {
  try {
    return await answer();
  } catch (error) {
    const isExpected = error instanceof CommandRejected;
    if (!isExpected) logger.error(`Could not execute "${command}"`, error);
    const code = isExpected ? error.code : ChatsErrorCode.StorageFailed;
    return { event: ChatEvent.CommandRejected, data: { commandId, code } };
  }
};
