import { ChatCommand } from '@murr/contracts/daemon/chats';

import type { MachineChats, Request } from './machine-chats';

/** `null` if the command is not about a chat or the chat is not known. */
export const chatIdOf = (
  { items, runs, chats }: MachineChats,
  { command }: Request,
): string | null => {
  switch (command.command) {
    case ChatCommand.Subscribe:
    case ChatCommand.ListMemory:
    case ChatCommand.LoadMemory:
    case ChatCommand.SaveMemory:
    case ChatCommand.ListMcpServers:
    case ChatCommand.SaveMcpServer:
    case ChatCommand.RemoveMcpServer:
    case ChatCommand.CheckMcpServer:
    case ChatCommand.StartMcpSignIn:
    case ChatCommand.FinishMcpSignIn:
    case ChatCommand.SignOutMcpServer:
    case ChatCommand.ListSkills:
    case ChatCommand.FindSkills:
    case ChatCommand.PreviewSkill:
    case ChatCommand.LoadSkillFile:
    case ChatCommand.InstallSkill:
    case ChatCommand.RemoveSkill:
      return null;
    case ChatCommand.StopRun:
    case ChatCommand.ContinueRun: {
      const { runId } = command.data;
      return (
        runs[runId]?.chatId ??
        Object.values(chats).find(({ latestRun }) => latestRun.id === runId)
          ?.id ??
        null
      );
    }
    case ChatCommand.ResendMessage:
      return items[command.data.messageId]?.chatId ?? null;
    case ChatCommand.AnswerApproval:
      return items[command.data.approvalId]?.chatId ?? null;
    case ChatCommand.AnswerQuestions:
      return items[command.data.formId]?.chatId ?? null;
    default:
      return command.data.chatId;
  }
};
