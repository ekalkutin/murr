import { createHash } from 'node:crypto';

import { Injectable } from '@nestjs/common';

import {
  ApprovalOptionKind,
  ApprovalStatus,
  ChatCommand,
  ChatItemKind,
  ChatsErrorCode,
  mainChatIdOf,
  MessageAuthor,
  MessageDelivery,
  QuestionFormStatus,
  RunStatus,
  type AnswerApprovalDto,
  type AnswerQuestionsDto,
  type ArchiveChatDto,
  type ChatCommandDto,
  type ChatDto,
  type ContinueRunDto,
  type CreateChatDto,
  type MarkReadDto,
  type NewMessageDto,
  type ResendMessageDto,
  type RestoreChatDto,
  type RunDto,
  type SendMessageDto,
  type StopRunDto,
} from '@murr/contracts/daemon/chats';

import { toCanonicalJson } from '../../domain/canonical-json.js';
import {
  createTitle,
  fitsQuestions,
  isArchivable,
  isContinuable,
  isWorking,
} from '../../domain/chat-rules.js';
import {
  AgentSessions,
  closeForms,
  closeRun,
  giveUpDelivery,
} from '../agent-sessions/index.js';
import { ChatStore } from '../ports/index.js';

import type { AgentFilesCommandDto } from './execute-agent-files-command.use-case.js';
import type { McpCommandDto } from './execute-mcp-command.use-case.js';

/** Команды, которые меняют чаты. */
export type ChangingCommandDto = Exclude<
  ChatCommandDto,
  | AgentFilesCommandDto
  | McpCommandDto
  | { command: typeof ChatCommand.Subscribe | typeof ChatCommand.LoadItems }
>;

/** Отказ или то, что нужно сделать, когда команда уже сохранена. */
type Outcome = ChatsErrorCode | (() => void);

const hashOf = (input: unknown): string =>
  createHash('sha256').update(toCanonicalJson(input)).digest('hex');

@Injectable()
export class ExecuteChatCommandUseCase {
  constructor(
    private readonly store: ChatStore,
    private readonly sessions: AgentSessions,
  ) {}

  /**
   * Возвращает код отказа. Если сохранить не удалось, бросает ошибку.
   *
   * `input` — команда, как её прислал клиент. Повтор сравниваем по ней: к
   * проверенной новая версия daemon может добавить поля по умолчанию.
   */
  public execute(
    command: ChangingCommandDto,
    input: unknown,
  ): ChatsErrorCode | null {
    // Иначе команда увидела бы чат таким, каким он был до сбоя записи.
    this.sessions.saveUnsaved();
    const hash = hashOf(input);
    let afterSave = () => {};

    const { rejection } = this.store.write(() => {
      const previous = this.store.findAnswer(command.id);
      if (previous)
        return previous.hash === hash
          ? previous
          : { rejection: ChatsErrorCode.IdTaken };

      const outcome = this.apply(command);
      const isRejected = typeof outcome === 'string';
      if (!isRejected) afterSave = outcome;

      const answer = { hash, rejection: isRejected ? outcome : null };
      this.store.saveAnswer(command.id, answer);
      return answer;
    });

    afterSave();
    return rejection;
  }

  private apply(command: ChangingCommandDto): Outcome {
    switch (command.command) {
      case ChatCommand.CreateChat:
        return this.createChat(command.data);
      case ChatCommand.SendMessage:
        return this.sendMessage(command.data);
      case ChatCommand.ResendMessage:
        return this.resendMessage(command.data);
      case ChatCommand.StopRun:
        return this.stopRun(command.data);
      case ChatCommand.ContinueRun:
        return this.continueRun(command.data);
      case ChatCommand.AnswerApproval:
        return this.answerApproval(command.data);
      case ChatCommand.AnswerQuestions:
        return this.answerQuestions(command.data);
      case ChatCommand.MarkRead:
        return this.markRead(command.data);
      case ChatCommand.ArchiveChat:
        return this.archiveChat(command.data);
      case ChatCommand.RestoreChat:
        return this.restoreChat(command.data);
    }
  }

  private createChat({ chatId, agentId, message }: CreateChatDto): Outcome {
    if (this.store.isAgentDeleted(agentId)) return ChatsErrorCode.AgentNotFound;
    // Главный чат один, а начать его могли сразу с двух устройств.
    const isMainStarted =
      chatId === mainChatIdOf(agentId) && this.store.hasChat(chatId);
    if (isMainStarted) return this.sendMessage({ chatId, message });
    if (this.store.isChatIdUsed(chatId) || this.store.findItem(message.id))
      return ChatsErrorCode.IdTaken;

    this.store.addChat({
      id: chatId,
      agentId,
      title: createTitle(message.text),
      createdAt: new Date().toISOString(),
    });
    const run = this.store.addRun(chatId);
    this.addMessage(run, message);
    return () => this.sessions.findOrCreate(chatId).deliver();
  }

  private sendMessage({ chatId, message }: SendMessageDto): Outcome {
    const chat = this.store.findChat(chatId);
    if (!chat) return ChatsErrorCode.ChatNotFound;
    if (this.store.findItem(message.id)) return ChatsErrorCode.IdTaken;

    return this.passMessage(chat, (run) => this.addMessage(run, message));
  }

  private resendMessage({
    messageId,
    runId,
    delivery,
  }: ResendMessageDto): Outcome {
    const message = this.store.findItem(messageId);
    if (
      message?.kind !== ChatItemKind.Message ||
      message.author !== MessageAuthor.Account
    )
      return ChatsErrorCode.MessageNotFound;
    if (message.runId !== runId || message.delivery !== delivery)
      return ChatsErrorCode.MessageDeliveryChanged;

    const chat = this.store.findChat(message.chatId);
    if (!chat) return ChatsErrorCode.ChatNotFound;

    // Задачу, которую прервали до этого сообщения, агент сам не вспомнит.
    const continuesWork =
      chat.latestRun.id === runId &&
      isContinuable(chat.latestRun) &&
      this.store.hasWorkBefore(message);
    return this.passMessage(
      chat,
      (run) =>
        this.store.saveItem({
          ...message,
          runId: run.id,
          delivery: MessageDelivery.Pending,
        }),
      { continuesWork },
    );
  }

  private stopRun({ runId }: StopRunDto): Outcome {
    const run = this.store.findRun(runId);
    if (!run) return ChatsErrorCode.RunNotFound;
    if (!isWorking(run)) return () => {};

    // Что уже передаётся, остановить нельзя: доставка закончится сама.
    const unsent = this.store
      .listPendingMessages(run.chatId)
      .filter(({ isSending }) => !isSending);
    giveUpDelivery(this.store, unsent);

    const session = this.sessions.find(run.chatId);
    if (session?.isOpen) return () => void session.stop();

    closeRun(this.store, run, { status: RunStatus.Cancelled });
    return () => void session?.close();
  }

  private continueRun({ runId }: ContinueRunDto): Outcome {
    const run = this.store.findRun(runId);
    if (!run) return ChatsErrorCode.RunNotFound;
    const { chatId } = run;
    const chat = this.store.findChat(chatId);
    if (chat?.latestRun.id !== runId || !isContinuable(run))
      return ChatsErrorCode.RunNotContinuable;
    if (chat.unknownMessageId) return ChatsErrorCode.RunNeedsResend;

    const undelivered = this.store.listUndeliveredMessages(runId);
    const continuesWork =
      this.store.hasWorkToContinue(runId) || !undelivered.length;
    const continued = this.store.addRun(chatId, { continuesWork });
    for (const message of undelivered)
      this.store.saveItem({
        ...message,
        runId: continued.id,
        delivery: MessageDelivery.Pending,
      });

    return () => {
      const session = this.sessions.findOrCreate(chatId);
      if (continuesWork) session.continue(continued.id);
      session.deliver();
    };
  }

  private answerApproval({ approvalId, optionId }: AnswerApprovalDto): Outcome {
    const approval = this.store.findItem(approvalId);
    if (approval?.kind !== ChatItemKind.Approval)
      return ChatsErrorCode.ApprovalNotFound;
    const option = approval.options.find(({ id }) => id === optionId);
    if (!option) return ChatsErrorCode.ApprovalNotFound;

    const session = this.sessions.find(approval.chatId);
    if (approval.status !== ApprovalStatus.Pending || !session)
      return ChatsErrorCode.ApprovalClosed;

    this.store.saveItem({
      ...approval,
      status:
        option.kind === ApprovalOptionKind.Approve
          ? ApprovalStatus.Approved
          : ApprovalStatus.Rejected,
      selectedOptionId: optionId,
    });
    return () => {
      session.answerApproval(approvalId, optionId);
      session.deliver();
    };
  }

  private answerQuestions({ formId, answers }: AnswerQuestionsDto): Outcome {
    const form = this.store.findItem(formId);
    if (form?.kind !== ChatItemKind.QuestionForm)
      return ChatsErrorCode.QuestionFormNotFound;

    const session = this.sessions.find(form.chatId);
    if (form.status !== QuestionFormStatus.Pending || !session)
      return ChatsErrorCode.QuestionFormClosed;
    if (answers && !fitsQuestions(form, answers))
      return ChatsErrorCode.AnswerInvalid;

    if (answers)
      this.store.saveItem({
        ...form,
        status: QuestionFormStatus.Answered,
        answers,
      });
    else closeForms(this.store, [form], QuestionFormStatus.Skipped);
    return () => session.answerQuestions(formId, answers);
  }

  private markRead({ chatId, position }: MarkReadDto): Outcome {
    const chat = this.store.findChat(chatId);
    if (!chat) return ChatsErrorCode.ChatNotFound;

    const seen = Math.min(position, chat.latestAgentMessagePosition);
    if (seen > chat.readPosition) this.store.saveReadPosition(chatId, seen);
    return () => {};
  }

  private archiveChat({ chatId }: ArchiveChatDto): Outcome {
    const chat = this.store.findChat(chatId);
    if (!chat) return ChatsErrorCode.ChatNotFound;
    if (!isArchivable(chat)) return ChatsErrorCode.ChatNotArchivable;

    this.store.archiveChat(chatId);
    return () => {};
  }

  private restoreChat({ chatId }: RestoreChatDto): Outcome {
    if (!this.store.hasChat(chatId)) return ChatsErrorCode.ChatNotFound;

    this.store.restoreChat(chatId);
    return () => {};
  }

  private passMessage(
    { id: chatId, latestRun }: ChatDto,
    save: (run: RunDto) => void,
    { continuesWork } = { continuesWork: false },
  ): () => void {
    // Написали вместо ответа: агент должен узнать об этом до сообщения.
    const skipped = this.store.listPendingForms(chatId);
    const run = isWorking(latestRun)
      ? latestRun
      : this.store.addRun(chatId, { continuesWork });
    save(run);
    closeForms(this.store, skipped, QuestionFormStatus.Skipped);

    return () => {
      const session = this.sessions.findOrCreate(chatId);
      for (const { id } of skipped) session.answerQuestions(id, null);
      if (continuesWork) session.continue(run.id);
      session.deliver();
    };
  }

  private addMessage(
    { id: runId, chatId }: RunDto,
    { id, text }: NewMessageDto,
  ): void {
    this.store.addItem({
      kind: ChatItemKind.Message,
      id,
      chatId,
      runId,
      createdAt: new Date().toISOString(),
      author: MessageAuthor.Account,
      delivery: MessageDelivery.Pending,
      text,
    });
  }
}
