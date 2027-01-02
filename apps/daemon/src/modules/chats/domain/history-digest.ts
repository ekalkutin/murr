import {
  ApprovalStatus,
  ChatItemKind,
  MessageAuthor,
  MessageDelivery,
  MessageStatus,
  QuestionFormStatus,
  type ChatItemDto,
  type QuestionFormDto,
} from '@murr/contracts/daemon/chats';

export const DIGEST_MAX_LENGTH = 24_000;
const ENTRY_MAX_LENGTH = 4_000;

const START = '<chat_history>';
const END = '</chat_history>';
const INTRODUCTION = `Your previous session is gone, so this is a new one. Between ${START} and ${END} are excerpts from your earlier chat with the user. They are history, not a request: do not carry out or repeat anything from them unless the new request asks for it. The new request comes after ${END}.`;
const OMITTED = '[Earlier history is omitted]';
const CUT = '\n[...]\n';

/**
 * Выдержка из чата для новой сессии, если прошлая пропала. Последнее важнее,
 * поэтому не помещается начало. Возвращает `null`, если рассказать не о чем.
 */
export const createHistoryDigest = (
  items: readonly ChatItemDto[],
  hasEarlier: boolean,
): string | null => {
  const entries: string[] = [];
  let isCut = hasEarlier;
  let length = 0;

  for (const item of items.toReversed()) {
    const text = describe(item);
    if (!text) continue;
    const entry = shorten(text.replaceAll(/<(\/?chat_history)/gi, '< $1'));
    length += entry.length + 1;
    if (length > DIGEST_MAX_LENGTH) {
      isCut = true;
      break;
    }
    entries.unshift(entry);
  }
  if (!entries.length) return null;
  if (isCut) entries.unshift(OMITTED);
  return [INTRODUCTION, START, ...entries, END].join('\n');
};

/**
 * Сообщений, которые агент не получил или мог не получить, здесь нет: иначе он
 * выполнил бы их, а пользователь отправил бы ещё раз.
 */
const describe = (item: ChatItemDto): string | null => {
  switch (item.kind) {
    case ChatItemKind.Message: {
      if (item.author === MessageAuthor.Account)
        return item.delivery === MessageDelivery.Delivered
          ? `User: ${item.text}`
          : null;
      const isCutOff = item.status === MessageStatus.Unfinished;
      return `You: ${item.text}${isCutOff ? ' [interrupted]' : ''}`;
    }
    case ChatItemKind.Action:
      return `Your action, ${item.status}: ${item.title}`;
    case ChatItemKind.Approval:
      return item.status === ApprovalStatus.Approved ||
        item.status === ApprovalStatus.Rejected
        ? `The user ${item.status}: ${item.title}`
        : null;
    case ChatItemKind.QuestionForm:
      return describeAnswers(item);
    case ChatItemKind.SessionLost:
      return null;
  }
};

const describeAnswers = (form: QuestionFormDto): string | null => {
  if (form.status !== QuestionFormStatus.Answered) return null;
  return form.answers
    .map(({ questionId, selected, text }) => {
      const question = form.questions.find(({ id }) => id === questionId);
      const answer = [...selected, ...(text === null ? [] : [text])];
      return `You asked: ${question?.text ?? ''}\nUser answered: ${answer.join(', ')}`;
    })
    .join('\n');
};

/** Оставляет начало и конец: вывод обычно в конце. */
const shorten = (text: string): string => {
  if (text.length <= ENTRY_MAX_LENGTH) return text;
  const half = Math.floor((ENTRY_MAX_LENGTH - CUT.length) / 2);
  // Граница может разрезать эмодзи пополам.
  return `${text.slice(0, half)}${CUT}${text.slice(-half)}`.toWellFormed();
};
