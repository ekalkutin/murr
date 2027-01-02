import { ChatCommand, ChatsErrorCode } from '@murr/contracts/daemon/chats';

import type { MachineChats, Request } from './machine-chats';
import { chatIdOf } from './request-chat';

/** Rejected commands that no entry of the feed shows. */
const SHOWN_APART: ReadonlySet<ChatCommand> = new Set([
  ChatCommand.LoadItems,
  ChatCommand.ResendMessage,
  ChatCommand.StopRun,
  ChatCommand.ContinueRun,
  ChatCommand.AnswerApproval,
  ChatCommand.AnswerQuestions,
  ChatCommand.ArchiveChat,
  ChatCommand.RestoreChat,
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
      !request.isHeld &&
      commands.includes(request.command.command) &&
      chatIdOf(state, request) === chatId,
  );

export const rejectionText = (code: ChatsErrorCode) => {
  switch (code) {
    case ChatsErrorCode.StorageFailed:
      return 'errorStorage';
    case ChatsErrorCode.InvalidCommand:
      return 'errorOutdated';
    case ChatsErrorCode.ChatNotArchivable:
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
