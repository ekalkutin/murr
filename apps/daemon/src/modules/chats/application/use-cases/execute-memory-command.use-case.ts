import { Injectable, Logger } from '@nestjs/common';

import {
  ChatCommand,
  ChatEvent,
  ChatsErrorCode,
  type ChatCommandDto,
  type ChatEventDto,
} from '@murr/contracts/daemon/chats';

import { MemoryRejected } from '../exceptions/index.js';
import { AgentMemory } from '../ports/index.js';

const MEMORY_COMMANDS = [
  ChatCommand.ListMemory,
  ChatCommand.LoadMemory,
  ChatCommand.SaveMemory,
] as const;

export type MemoryCommandDto = Extract<
  ChatCommandDto,
  { command: (typeof MEMORY_COMMANDS)[number] }
>;

export const isMemoryCommand = (
  command: ChatCommandDto,
): command is MemoryCommandDto =>
  MEMORY_COMMANDS.some((name) => name === command.command);

/** Мимо `ChatStore`: память не должна остаться в базе чатов. */
@Injectable()
export class ExecuteMemoryCommandUseCase {
  private readonly logger = new Logger('Chats');

  constructor(private readonly memory: AgentMemory) {}

  /** Возвращает ответ клиенту, отказ тоже. */
  public async execute(command: MemoryCommandDto): Promise<ChatEventDto> {
    try {
      return await this.answer(command);
    } catch (error) {
      if (!(error instanceof MemoryRejected))
        this.logger.error(`Could not execute "${command.command}"`, error);
      return {
        event: ChatEvent.CommandRejected,
        data: {
          commandId: command.id,
          code:
            error instanceof MemoryRejected
              ? error.code
              : ChatsErrorCode.StorageFailed,
        },
      };
    }
  }

  private async answer(command: MemoryCommandDto): Promise<ChatEventDto> {
    const commandId = command.id;
    switch (command.command) {
      case ChatCommand.ListMemory: {
        const files = await this.memory.list(command.data.agentId);
        return { event: ChatEvent.MemoryListed, data: { commandId, files } };
      }
      case ChatCommand.LoadMemory: {
        const loaded = await this.memory.load(command.data);
        return {
          event: ChatEvent.MemoryLoaded,
          data: { commandId, ...loaded },
        };
      }
      case ChatCommand.SaveMemory: {
        const saved = await this.memory.save(command.data);
        return { event: ChatEvent.MemorySaved, data: { commandId, ...saved } };
      }
    }
  }
}
