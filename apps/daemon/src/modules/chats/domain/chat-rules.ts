import {
  ActionStatus,
  ApprovalStatus,
  ChatItemKind,
  mainChatIdOf,
  MessageAuthor,
  MessageStatus,
  QuestionFormStatus,
  RunStatus,
  type ActionDto,
  type AgentMessageDto,
  type ApprovalDto,
  type ChatDto,
  type ChatItemDto,
  type QuestionAnswerDto,
  type QuestionFormDto,
  type RunDto,
  type RunFailureCode,
} from '@murr/contracts/daemon/chats';

const TITLE_MAX_LENGTH = 80;

export type RunResult = Readonly<
  | {
      status:
        | typeof RunStatus.Completed
        | typeof RunStatus.Cancelled
        | typeof RunStatus.Interrupted;
    }
  | {
      status: typeof RunStatus.Failed;
      failureReason: string | null;
      failureCode?: RunFailureCode;
    }
>;

/**
 * Запись, которую агент не закончит без своего run. Вопросов здесь нет: они могут
 * его пережить.
 */
export type OpenItem =
  | AgentMessageDto
  | ActionDto
  | Extract<
      ApprovalDto,
      { status: typeof ApprovalStatus.Pending | typeof ApprovalStatus.Expired }
    >;

export type UnansweredForm = Exclude<
  QuestionFormDto,
  { status: typeof QuestionFormStatus.Answered }
>;

export const isWorking = ({ status }: RunDto): boolean =>
  status === RunStatus.Running || status === RunStatus.Waiting;

/** Иначе работа или вопрос агента пропали бы из виду. Главный чат есть всегда. */
export const isArchivable = ({
  id,
  agentId,
  latestRun,
  needsAnswer,
}: ChatDto): boolean =>
  id !== mainChatIdOf(agentId) && !isWorking(latestRun) && !needsAnswer;

export const isContinuable = ({ status }: RunDto): boolean =>
  status === RunStatus.Interrupted || status === RunStatus.Failed;

export const isOpenItem = (item: ChatItemDto): item is OpenItem => {
  switch (item.kind) {
    case ChatItemKind.Message:
      return (
        item.author === MessageAuthor.Agent &&
        item.status === MessageStatus.Streaming
      );
    case ChatItemKind.Action:
      return (
        item.status === ActionStatus.Pending ||
        item.status === ActionStatus.Running
      );
    case ChatItemKind.Approval:
      return item.status === ApprovalStatus.Pending;
    case ChatItemKind.QuestionForm:
    case ChatItemKind.SessionLost:
    case ChatItemKind.WorkStopped:
      return false;
  }
};

export const createTitle = (text: string): string => {
  const [firstLine = ''] = text.trim().split('\n');
  const characters = [...firstLine.trim()];
  return characters.length > TITLE_MAX_LENGTH
    ? `${characters.slice(0, TITLE_MAX_LENGTH - 1).join('')}…`
    : characters.join('');
};

/** Закрывает то, что осталось незаконченным, когда закончился run. */
export const closeItem = (
  item: OpenItem,
  runStatus: RunResult['status'],
): ChatItemDto => {
  const isCompleted = runStatus === RunStatus.Completed;

  switch (item.kind) {
    case ChatItemKind.Message:
      return {
        ...item,
        status: isCompleted
          ? MessageStatus.Completed
          : MessageStatus.Unfinished,
      };
    case ChatItemKind.Action:
      return {
        ...item,
        status: isCompleted ? ActionStatus.Completed : ActionStatus.Cancelled,
      };
    case ChatItemKind.Approval:
      return { ...item, status: ApprovalStatus.Expired };
  }
};

export const fitsQuestions = (
  { questions }: QuestionFormDto,
  answers: readonly QuestionAnswerDto[],
): boolean =>
  answers.every(({ questionId, selected, text }) => {
    const question = questions.find(({ id }) => id === questionId);
    if (!question) return false;

    const isKnown = (label: string) =>
      question.options.some((option) => option.label === label);
    const count = selected.length + (text === null ? 0 : 1);
    return (
      selected.every(isKnown) &&
      (text === null || question.allowsOwnAnswer) &&
      (question.multiSelect || count === 1)
    );
  });
