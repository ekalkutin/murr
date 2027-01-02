import {
  ActionStatus,
  ApprovalOptionKind,
  ApprovalStatus,
  ChatCommand,
  ChatEvent,
  ChatItemKind,
  ChatsErrorCode,
  MessageAuthor,
  MessageDelivery,
  MessageStatus,
  QuestionFormStatus,
  RunStatus,
  type AccountMessageDto,
  type AnswerApprovalDto,
  type AnswerQuestionsDto,
  type ApprovalDto,
  type ChatCommandDto,
  type ChatEventDto,
  type ChatItemDto,
  type LoadItemsDto,
  type NewMessageDto,
  type QuestionDto,
  type ResendMessageDto,
} from '@murr/contracts/daemon/chats';

import { MockChat } from './mock-chat';
import type { MockMcp } from './mock-mcp';
import type { MockMemory } from './mock-memory';
import type { MockSkills } from './mock-skills';

export type WorkStep =
  | { kind: 'think'; ms: number }
  | { kind: 'act'; title: string; ms: number }
  | { kind: 'say'; text: string }
  | {
      kind: 'ask-approval';
      request: Pick<ApprovalDto, 'title' | 'description' | 'options'>;
    }
  | { kind: 'ask-questions'; questions: QuestionDto[] };

export type Replies = {
  toMessage: (text: string) => WorkStep[];
  toContinue: () => WorkStep[];
  toApproval: (isApproved: boolean) => WorkStep[];
  toAnswers: (isSkipped: boolean) => WorkStep[];
};

type Options = {
  replies: Replies;
  rejectsMessages?: boolean;
  /** Missing in a Murr that is too old for it. */
  memory?: MockMemory;
  /** Missing in a Murr that is too old for it. */
  skills?: MockSkills;
  /** Missing in a Murr that is too old for it. */
  mcp?: MockMcp;
};

const PAGE_SIZE = 20;
const TITLE_LENGTH = 60;
const ACCEPT_DELAY_MS = 120;
const WORD_MS = 45;
const FIND_SKILLS_MS = 1500;

class Rejection extends Error {
  readonly code: ChatsErrorCode;

  constructor(code: ChatsErrorCode) {
    super(code);
    this.code = code;
  }
}

const isAccountMessage = (item: ChatItemDto): item is AccountMessageDto =>
  item.kind === ChatItemKind.Message && item.author === MessageAuthor.Account;

/** Follows the rules of the chats contract, but plays prepared replies. */
export class MockDaemon {
  readonly #chats: Map<string, MockChat>;
  readonly #options: Options;
  readonly #storeId = crypto.randomUUID();
  readonly #listeners = new Set<(event: ChatEventDto) => void>();
  readonly #steps = new Map<string, WorkStep[]>();
  /** Aborted when the work of a chat stops. */
  readonly #works = new Map<string, AbortController>();
  #seq = 1;

  constructor(chats: MockChat[], options: Options) {
    this.#chats = new Map(chats.map((chat) => [chat.id, chat]));
    this.#options = options;
    for (const chat of chats) chat.goLive();
  }

  listen(listener: (event: ChatEventDto) => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  handle(command: ChatCommandDto): void {
    setTimeout(() => {
      try {
        this.#execute(command);
        this.#emit({
          event: ChatEvent.CommandAccepted,
          data: { commandId: command.id },
        });
      } catch (error) {
        if (!(error instanceof Rejection)) throw error;
        this.#emit({
          event: ChatEvent.CommandRejected,
          data: { commandId: command.id, code: error.code },
        });
      }
    }, ACCEPT_DELAY_MS);
  }

  /** Gives the agent something to do in the current run. */
  work(chat: MockChat, steps: WorkStep[]): void {
    const queue = this.#steps.get(chat.id) ?? [];
    this.#steps.set(chat.id, [...queue, ...steps]);
    if (!this.#works.has(chat.id)) void this.#play(chat);
  }

  shutDown(): void {
    for (const work of this.#works.values()) work.abort();
    this.#listeners.clear();
  }

  #execute(command: ChatCommandDto): void {
    switch (command.command) {
      case ChatCommand.Subscribe:
        return this.#emit({
          event: ChatEvent.Snapshot,
          data: {
            cursor: { storeId: this.#storeId, seq: this.#seq },
            chats: [...this.#chats.values()].map((chat) => chat.toDto()),
          },
        });
      case ChatCommand.LoadItems:
        return this.#loadItems(command.id, command.data);
      case ChatCommand.CreateChat: {
        const { chatId, agentId, message } = command.data;
        const title = message.text.trim().slice(0, TITLE_LENGTH);
        return this.#createChat(
          new MockChat(agentId, title, { id: chatId }),
          message,
        );
      }
      case ChatCommand.SendMessage:
        return this.#sendMessage(
          this.#chat(command.data.chatId),
          command.data.message,
        );
      case ChatCommand.ResendMessage:
        return this.#resend(command.data);
      case ChatCommand.StopRun: {
        const chat = this.#chatOfRun(command.data.runId);
        if (chat.run.id === command.data.runId && chat.isActive)
          this.#stop(chat);
        return;
      }
      case ChatCommand.ContinueRun:
        return this.#continue(command.data.runId);
      case ChatCommand.AnswerApproval:
        return this.#answerApproval(command.data);
      case ChatCommand.AnswerQuestions:
        return this.#answerQuestions(command.data);
      case ChatCommand.MarkRead: {
        const chat = this.#chat(command.data.chatId);
        chat.markRead(command.data.position);
        return this.#emitChat(chat);
      }
      case ChatCommand.ArchiveChat: {
        const chat = this.#chat(command.data.chatId);
        if (chat.isActive || chat.pending.length)
          throw new Rejection(ChatsErrorCode.ChatNotArchivable);
        chat.archive();
        return this.#emitChat(chat);
      }
      case ChatCommand.RestoreChat: {
        const chat = this.#chat(command.data.chatId);
        chat.restore();
        return this.#emitChat(chat);
      }
      case ChatCommand.ListMemory:
        return this.#emit({
          event: ChatEvent.MemoryListed,
          data: {
            commandId: command.id,
            files: this.#memory().list(command.data.agentId),
          },
        });
      case ChatCommand.LoadMemory: {
        const { agentId, file } = command.data;
        return this.#emit({
          event: ChatEvent.MemoryLoaded,
          data: {
            commandId: command.id,
            ...this.#memory().load(agentId, file),
          },
        });
      }
      case ChatCommand.SaveMemory: {
        const hash = this.#memory().save(command.data);
        if (hash === undefined)
          throw new Rejection(ChatsErrorCode.MemoryChanged);
        return this.#emit({
          event: ChatEvent.MemorySaved,
          data: { commandId: command.id, hash },
        });
      }
      case ChatCommand.ListSkills:
        return this.#emit({
          event: ChatEvent.SkillsListed,
          data: {
            commandId: command.id,
            skills: this.#skills().list(command.data.agentId),
          },
        });
      case ChatCommand.FindSkills: {
        const skills = this.#checked(this.#skills().find(command.data.link));
        setTimeout(
          () =>
            this.#emit({
              event: ChatEvent.SkillsFound,
              data: { commandId: command.id, skills },
            }),
          FIND_SKILLS_MS,
        );
        return;
      }
      case ChatCommand.PreviewSkill:
        return this.#emit({
          event: ChatEvent.SkillPreviewed,
          data: {
            commandId: command.id,
            skill: this.#checked(this.#skills().preview(command.data.source)),
          },
        });
      case ChatCommand.LoadSkillFile:
        return this.#emit({
          event: ChatEvent.SkillFileLoaded,
          data: {
            commandId: command.id,
            text: this.#skills().load(command.data),
          },
        });
      case ChatCommand.InstallSkill:
        return this.#emit({
          event: ChatEvent.SkillInstalled,
          data: {
            commandId: command.id,
            skill: this.#checked(this.#skills().install(command.data)),
          },
        });
      case ChatCommand.RemoveSkill:
        this.#skills().remove(command.data);
        return this.#emit({
          event: ChatEvent.SkillRemoved,
          data: { commandId: command.id },
        });
      case ChatCommand.ListMcpServers:
      case ChatCommand.SaveMcpServer:
      case ChatCommand.RemoveMcpServer:
      case ChatCommand.CheckMcpServer:
      case ChatCommand.StartMcpSignIn:
      case ChatCommand.FinishMcpSignIn:
      case ChatCommand.SignOutMcpServer: {
        const { mcp } = this.#options;
        if (!mcp) throw new Rejection(ChatsErrorCode.InvalidCommand);
        const answer = this.#checked(mcp.answer(command));
        setTimeout(() => {
          this.#emit(answer);
          if (
            answer.event === ChatEvent.McpServerUpdated ||
            answer.event === ChatEvent.McpServerRemoved
          )
            this.#emit({
              event: ChatEvent.McpServersChanged,
              data: { servers: mcp.servers },
            });
        }, mcp.delayMsOf(command));
        return;
      }
    }
  }

  #loadItems(commandId: string, data: LoadItemsDto): void {
    const { items, runs } = this.#chat(data.chatId);
    const before = data.beforePosition ?? Infinity;
    const earlier = items.filter(({ position }) => position < before);
    const page = earlier.slice(-PAGE_SIZE);
    const first = page[0]?.position ?? 0;
    const runIds = new Set(page.map(({ runId }) => runId));
    this.#emit({
      event: ChatEvent.ItemsLoaded,
      data: {
        commandId,
        items: page,
        runs: runs.filter(
          ({ id, position }) =>
            runIds.has(id) || (position >= first && position < before),
        ),
        hasMore: earlier.length > page.length,
      },
    });
  }

  #createChat(chat: MockChat, message: NewMessageDto): void {
    this.#checkMessages();
    this.#chats.set(chat.id, chat);
    chat.startRun();
    this.#emitRun(chat);
    this.#deliver(chat, message);
  }

  #sendMessage(chat: MockChat, message: NewMessageDto): void {
    this.#checkMessages();
    this.#skipQuestions(chat);
    if (!chat.isActive) {
      chat.startRun();
      this.#emitRun(chat);
    }
    this.#deliver(chat, message);
  }

  #deliver(chat: MockChat, { id, text }: NewMessageDto): void {
    const waits = chat.pending.length > 0;
    this.#emitItem(
      chat.accountMessage(
        text,
        waits ? MessageDelivery.Pending : MessageDelivery.Delivered,
        id,
      ),
    );
    this.#emitChat(chat);
    if (!waits) this.#resume(chat, this.#options.replies.toMessage(text));
  }

  #resend({ messageId, runId, delivery }: ResendMessageDto): void {
    this.#checkMessages();
    const chat = this.#chatOfItem(messageId, ChatsErrorCode.MessageNotFound);
    const message = chat.items
      .filter(isAccountMessage)
      .find(({ id }) => id === messageId);
    if (!message) throw new Rejection(ChatsErrorCode.MessageNotFound);
    if (message.runId !== runId || message.delivery !== delivery)
      throw new Rejection(ChatsErrorCode.MessageDeliveryChanged);

    const { run } = chat;
    const firstTask = chat.items
      .filter(isAccountMessage)
      .find((item) => item.runId === run.id);
    const hasUnfinishedWork =
      (run.status === RunStatus.Failed ||
        run.status === RunStatus.Interrupted) &&
      firstTask?.id !== messageId;

    this.#skipQuestions(chat);
    if (!chat.isActive) {
      chat.startRun();
      this.#emitRun(chat);
    }
    const waits = chat.pending.length > 0;
    this.#change(chat, {
      ...message,
      runId: chat.run.id,
      delivery: waits ? MessageDelivery.Pending : MessageDelivery.Delivered,
    });
    this.#emitChat(chat);
    if (!waits)
      this.#resume(chat, [
        ...(hasUnfinishedWork ? this.#options.replies.toContinue() : []),
        ...this.#options.replies.toMessage(message.text),
      ]);
  }

  #continue(runId: string): void {
    const chat = this.#chatOfRun(runId);
    const { run } = chat;
    if (
      run.id !== runId ||
      (run.status !== RunStatus.Failed && run.status !== RunStatus.Interrupted)
    )
      throw new Rejection(ChatsErrorCode.RunNotContinuable);
    if (chat.toDto().unknownMessageId)
      throw new Rejection(ChatsErrorCode.RunNeedsResend);

    const undelivered = chat.items
      .filter(isAccountMessage)
      .filter(
        (message) =>
          message.runId === runId &&
          message.delivery === MessageDelivery.Undelivered,
      );
    const next = chat.startRun();
    this.#emitRun(chat);
    for (const message of undelivered)
      this.#change(chat, {
        ...message,
        runId: next.id,
        delivery: MessageDelivery.Delivered,
      });
    this.#emitChat(chat);
    this.#resume(chat, this.#options.replies.toContinue());
  }

  #stop(chat: MockChat): void {
    this.#works.get(chat.id)?.abort();
    this.#works.delete(chat.id);
    this.#steps.delete(chat.id);

    for (const item of chat.items) {
      if (item.kind === ChatItemKind.Action) {
        if (
          item.status === ActionStatus.Running ||
          item.status === ActionStatus.Pending
        )
          this.#change(chat, { ...item, status: ActionStatus.Cancelled });
      } else if (item.kind === ChatItemKind.Approval) {
        if (item.status === ApprovalStatus.Pending)
          this.#change(chat, { ...item, status: ApprovalStatus.Expired });
      } else if (item.kind === ChatItemKind.QuestionForm) {
        if (item.status === QuestionFormStatus.Pending)
          this.#change(chat, { ...item, status: QuestionFormStatus.Expired });
      } else if (isAccountMessage(item)) {
        if (item.delivery === MessageDelivery.Pending)
          this.#change(chat, {
            ...item,
            delivery: MessageDelivery.Undelivered,
          });
      } else if (
        item.kind === ChatItemKind.Message &&
        item.status === MessageStatus.Streaming
      )
        this.#change(chat, { ...item, status: MessageStatus.Unfinished });
    }
    chat.setRunStatus(RunStatus.Cancelled);
    this.#emitRun(chat);
    this.#emitChat(chat);
  }

  #answerApproval({ approvalId, optionId }: AnswerApprovalDto): void {
    const chat = this.#chatOfItem(approvalId, ChatsErrorCode.ApprovalNotFound);
    const approval = chat.items.find(({ id }) => id === approvalId);
    if (approval?.kind !== ChatItemKind.Approval)
      throw new Rejection(ChatsErrorCode.ApprovalNotFound);
    const option = approval.options.find(({ id }) => id === optionId);
    if (!option) throw new Rejection(ChatsErrorCode.ApprovalNotFound);
    if (approval.status !== ApprovalStatus.Pending)
      throw new Rejection(ChatsErrorCode.ApprovalClosed);

    const isApproved = option.kind === ApprovalOptionKind.Approve;
    this.#change(chat, {
      ...approval,
      status: isApproved ? ApprovalStatus.Approved : ApprovalStatus.Rejected,
      selectedOptionId: option.id,
    });
    if (chat.pending.length > 0) return this.#emitChat(chat);

    const steps = this.#options.replies.toApproval(isApproved);
    for (const message of chat.items.filter(isAccountMessage)) {
      if (message.delivery !== MessageDelivery.Pending) continue;
      this.#change(chat, { ...message, delivery: MessageDelivery.Delivered });
      steps.push(...this.#options.replies.toMessage(message.text));
    }
    this.#resume(chat, steps);
  }

  #answerQuestions({ formId, answers }: AnswerQuestionsDto): void {
    const chat = this.#chatOfItem(formId, ChatsErrorCode.QuestionFormNotFound);
    const form = chat.items.find(({ id }) => id === formId);
    if (form?.kind !== ChatItemKind.QuestionForm)
      throw new Rejection(ChatsErrorCode.QuestionFormNotFound);
    if (form.status !== QuestionFormStatus.Pending)
      throw new Rejection(ChatsErrorCode.QuestionFormClosed);

    this.#change(
      chat,
      answers
        ? { ...form, status: QuestionFormStatus.Answered, answers }
        : { ...form, status: QuestionFormStatus.Skipped },
    );
    this.#resume(chat, this.#options.replies.toAnswers(answers === null));
  }

  #skipQuestions(chat: MockChat): void {
    for (const item of chat.pending)
      if (item.kind === ChatItemKind.QuestionForm)
        this.#change(chat, { ...item, status: QuestionFormStatus.Skipped });
  }

  /** Also takes the run out of waiting. */
  #resume(chat: MockChat, steps: WorkStep[]): void {
    if (chat.run.status === RunStatus.Waiting) {
      chat.setRunStatus(RunStatus.Running);
      this.#emitRun(chat);
    }
    this.#emitChat(chat);
    this.work(chat, steps);
  }

  async #play(chat: MockChat): Promise<void> {
    const work = new AbortController();
    this.#works.set(chat.id, work);
    const wait = (ms: number) =>
      new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, ms);
        work.signal.addEventListener('abort', () => clearTimeout(timer));
      });

    for (;;) {
      const step = this.#steps.get(chat.id)?.shift();
      if (!step) break;
      switch (step.kind) {
        case 'think':
          await wait(step.ms);
          break;
        case 'act': {
          const action = chat.action(step.title, ActionStatus.Running);
          this.#emitItem(action);
          await wait(step.ms);
          this.#change(chat, { ...action, status: ActionStatus.Completed });
          break;
        }
        case 'say': {
          const message = chat.agentMessage('', MessageStatus.Streaming);
          this.#emitItem(message);
          for (const word of step.text.matchAll(/\S+\s*/g)) {
            await wait(WORD_MS);
            const end = word.index + word[0].length;
            chat.replace({ ...message, text: step.text.slice(0, end) });
            this.#emit({
              event: ChatEvent.MessageChunk,
              data: {
                chatId: chat.id,
                messageId: message.id,
                offset: word.index,
                text: word[0],
              },
            });
          }
          this.#change(chat, {
            ...message,
            text: step.text,
            status: MessageStatus.Completed,
          });
          this.#emitChat(chat);
          break;
        }
        case 'ask-approval':
          this.#emitItem(chat.approval(step.request));
          return this.#waitForAnswer(chat);
        case 'ask-questions':
          this.#emitItem(chat.questionForm(step.questions));
          return this.#waitForAnswer(chat);
      }
    }
    this.#works.delete(chat.id);
    chat.setRunStatus(RunStatus.Completed);
    this.#emitRun(chat);
    this.#emitChat(chat);
  }

  #waitForAnswer(chat: MockChat): void {
    this.#works.delete(chat.id);
    chat.setRunStatus(RunStatus.Waiting);
    this.#emitRun(chat);
    this.#emitChat(chat);
  }

  #memory(): MockMemory {
    const { memory } = this.#options;
    if (!memory) throw new Rejection(ChatsErrorCode.InvalidCommand);
    return memory;
  }

  #skills(): MockSkills {
    const { skills } = this.#options;
    if (!skills) throw new Rejection(ChatsErrorCode.InvalidCommand);
    return skills;
  }

  #checked<Result>(result: Result | ChatsErrorCode): Result {
    if (typeof result === 'string')
      throw new Rejection(result as ChatsErrorCode);
    return result as Result;
  }

  #checkMessages(): void {
    if (this.#options.rejectsMessages)
      throw new Rejection(ChatsErrorCode.StorageFailed);
  }

  #chat(chatId: string): MockChat {
    const chat = this.#chats.get(chatId);
    if (!chat) throw new Rejection(ChatsErrorCode.ChatNotFound);
    return chat;
  }

  #chatOfRun(runId: string): MockChat {
    for (const chat of this.#chats.values())
      if (chat.runs.some(({ id }) => id === runId)) return chat;
    throw new Rejection(ChatsErrorCode.RunNotFound);
  }

  #chatOfItem(itemId: string, code: ChatsErrorCode): MockChat {
    for (const chat of this.#chats.values())
      if (chat.items.some(({ id }) => id === itemId)) return chat;
    throw new Rejection(code);
  }

  #change(chat: MockChat, item: ChatItemDto): void {
    this.#emitItem(chat.replace(item));
  }

  #emitItem(item: ChatItemDto): void {
    this.#emit({
      event: ChatEvent.ItemChanged,
      data: { seq: ++this.#seq, item },
    });
  }

  #emitRun({ run }: MockChat): void {
    this.#emit({
      event: ChatEvent.RunChanged,
      data: { seq: ++this.#seq, run },
    });
  }

  #emitChat(chat: MockChat): void {
    this.#emit({
      event: ChatEvent.ChatChanged,
      data: { seq: ++this.#seq, chat: chat.toDto() },
    });
  }

  #emit(event: ChatEventDto): void {
    for (const listener of this.#listeners) listener(event);
  }
}
