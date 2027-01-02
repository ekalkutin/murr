import { Injectable, Logger } from '@nestjs/common';

import {
  ChatCommand,
  ChatEvent,
  ChatsErrorCode,
  type ChatCommandDto,
  type ChatEventDto,
} from '@murr/contracts/daemon/chats';

import { AgentFilesRejected } from '../exceptions/index.js';
import { AgentMemory, AgentSkills } from '../ports/index.js';

const AGENT_FILES_COMMANDS = [
  ChatCommand.ListMemory,
  ChatCommand.LoadMemory,
  ChatCommand.SaveMemory,
  ChatCommand.ListSkills,
  ChatCommand.FindSkills,
  ChatCommand.PreviewSkill,
  ChatCommand.LoadSkillFile,
  ChatCommand.InstallSkill,
  ChatCommand.RemoveSkill,
] as const;

export type AgentFilesCommandDto = Extract<
  ChatCommandDto,
  { command: (typeof AGENT_FILES_COMMANDS)[number] }
>;

export const isAgentFilesCommand = (
  command: ChatCommandDto,
): command is AgentFilesCommandDto =>
  AGENT_FILES_COMMANDS.some((name) => name === command.command);

/** Память и skills. Мимо `ChatStore`: в базе чатов они остаться не должны. */
@Injectable()
export class ExecuteAgentFilesCommandUseCase {
  private readonly logger = new Logger('Chats');

  constructor(
    private readonly memory: AgentMemory,
    private readonly skills: AgentSkills,
  ) {}

  /** Возвращает ответ клиенту, отказ тоже. */
  public async execute(command: AgentFilesCommandDto): Promise<ChatEventDto> {
    try {
      return await this.answer(command);
    } catch (error) {
      if (!(error instanceof AgentFilesRejected))
        this.logger.error(`Could not execute "${command.command}"`, error);
      return {
        event: ChatEvent.CommandRejected,
        data: {
          commandId: command.id,
          code:
            error instanceof AgentFilesRejected
              ? error.code
              : ChatsErrorCode.StorageFailed,
        },
      };
    }
  }

  private async answer(command: AgentFilesCommandDto): Promise<ChatEventDto> {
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
      case ChatCommand.ListSkills: {
        const skills = await this.skills.list(command.data.agentId);
        return { event: ChatEvent.SkillsListed, data: { commandId, skills } };
      }
      case ChatCommand.FindSkills: {
        const skills = await this.skills.find(command.data.link);
        return { event: ChatEvent.SkillsFound, data: { commandId, skills } };
      }
      case ChatCommand.PreviewSkill: {
        const skill = await this.skills.preview(command.data.source);
        return { event: ChatEvent.SkillPreviewed, data: { commandId, skill } };
      }
      case ChatCommand.LoadSkillFile: {
        const text = await this.skills.readFile(command.data);
        return { event: ChatEvent.SkillFileLoaded, data: { commandId, text } };
      }
      case ChatCommand.InstallSkill: {
        const skill = await this.skills.install(command.data);
        return { event: ChatEvent.SkillInstalled, data: { commandId, skill } };
      }
      case ChatCommand.RemoveSkill:
        await this.skills.remove(command.data);
        return { event: ChatEvent.SkillRemoved, data: { commandId } };
    }
  }
}
