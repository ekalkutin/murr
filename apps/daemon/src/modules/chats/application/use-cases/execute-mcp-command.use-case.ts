import { Injectable, Logger } from '@nestjs/common';

import {
  ChatCommand,
  ChatEvent,
  type ChatCommandDto,
  type ChatEventDto,
} from '@murr/contracts/daemon/chats';

import { MachineMcpServers } from '../ports/index.js';

import { answerCommand } from './answer-command.js';

const MCP_COMMANDS = [
  ChatCommand.ListMcpServers,
  ChatCommand.SaveMcpServer,
  ChatCommand.RemoveMcpServer,
  ChatCommand.CheckMcpServer,
  ChatCommand.StartMcpSignIn,
  ChatCommand.FinishMcpSignIn,
  ChatCommand.SignOutMcpServer,
] as const;

export type McpCommandDto = Extract<
  ChatCommandDto,
  { command: (typeof MCP_COMMANDS)[number] }
>;

export const isMcpCommand = (
  command: ChatCommandDto,
): command is McpCommandDto =>
  MCP_COMMANDS.some((name) => name === command.command);

/** Мимо `ChatStore`: в командах бывают ключи, и в базе им не место. */
@Injectable()
export class ExecuteMcpCommandUseCase {
  private readonly logger = new Logger('Chats');

  constructor(private readonly servers: MachineMcpServers) {}

  public execute(command: McpCommandDto): Promise<ChatEventDto> {
    return answerCommand(command, () => this.answer(command), this.logger);
  }

  private async answer(command: McpCommandDto): Promise<ChatEventDto> {
    const commandId = command.id;
    switch (command.command) {
      case ChatCommand.ListMcpServers: {
        const servers = await this.servers.list();
        return {
          event: ChatEvent.McpServersListed,
          data: { commandId, servers },
        };
      }
      case ChatCommand.SaveMcpServer: {
        const server = await this.servers.save(command.data);
        return {
          event: ChatEvent.McpServerUpdated,
          data: { commandId, server },
        };
      }
      case ChatCommand.RemoveMcpServer:
        await this.servers.remove(command.data.serverId);
        return { event: ChatEvent.McpServerRemoved, data: { commandId } };
      case ChatCommand.CheckMcpServer: {
        const check = await this.servers.check(command.data.serverId);
        return {
          event: ChatEvent.McpServerChecked,
          data: { commandId, ...check },
        };
      }
      case ChatCommand.StartMcpSignIn: {
        const url = await this.servers.startSignIn(command.data);
        return { event: ChatEvent.McpSignInStarted, data: { commandId, url } };
      }
      case ChatCommand.FinishMcpSignIn: {
        const server = await this.servers.finishSignIn(command.data.query);
        return {
          event: ChatEvent.McpServerUpdated,
          data: { commandId, server },
        };
      }
      case ChatCommand.SignOutMcpServer: {
        const server = await this.servers.signOut(command.data.serverId);
        return {
          event: ChatEvent.McpServerUpdated,
          data: { commandId, server },
        };
      }
    }
  }
}
