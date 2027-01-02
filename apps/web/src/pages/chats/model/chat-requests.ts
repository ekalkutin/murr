import { ChatCommand, ChatsErrorCode } from '@murr/contracts/daemon/chats';

import type { MachineChats, Request } from './machine-chats';

/** `null` if the command is not about a chat or the chat is not known. */
const chatIdOf = (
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

/** Rejected commands that no entry of the feed shows. */
const SHOWN_APART: ReadonlySet<ChatCommand> = new Set([
  ChatCommand.LoadItems,
  ChatCommand.ResendMessage,
  ChatCommand.StopRun,
  ChatCommand.ContinueRun,
  ChatCommand.AnswerApproval,
  ChatCommand.AnswerQuestions,
]);

export const rejectedActions = (
  state: MachineChats,
  chatId: string,
): Request[] =>
  Object.values(state.requests).filter(
    (request) =>
      request.rejection !== null &&
      SHOWN_APART.has(request.command.command) &&
      chatIdOf(state, request) === chatId,
  );

/** The daemon has not answered yet, so the same button must not work twice. */
export const isRequested = (
  state: MachineChats,
  chatId: string,
  ...commands: ChatCommand[]
): boolean =>
  Object.values(state.requests).some(
    (request) =>
      request.rejection === null &&
      commands.includes(request.command.command) &&
      chatIdOf(state, request) === chatId,
  );

export const rejectionText = (code: ChatsErrorCode) => {
  switch (code) {
    case ChatsErrorCode.StorageFailed:
      return 'errorStorage';
    case ChatsErrorCode.MessageDeliveryChanged:
    case ChatsErrorCode.RunNotContinuable:
    case ChatsErrorCode.RunNeedsResend:
    case ChatsErrorCode.ApprovalClosed:
    case ChatsErrorCode.QuestionFormClosed:
      return 'errorChanged';
    case ChatsErrorCode.AgentNotFound:
    case ChatsErrorCode.ChatNotFound:
    case ChatsErrorCode.MessageNotFound:
    case ChatsErrorCode.RunNotFound:
    case ChatsErrorCode.ApprovalNotFound:
    case ChatsErrorCode.QuestionFormNotFound:
      return 'errorGone';
    default:
      return 'errorOther';
  }
};
