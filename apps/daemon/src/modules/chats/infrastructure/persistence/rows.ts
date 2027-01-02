import type { SQLOutputValue } from 'node:sqlite';

import {
  ApprovalStatus,
  ChatItemKind,
  MessageAuthor,
  QuestionFormStatus,
  RunStatus,
  type ActionStatus,
  type ApprovalOptionDto,
  type ChatDto,
  type ChatItemDto,
  type MessageDelivery,
  type MessageStatus,
  type QuestionAnswerDto,
  type QuestionDto,
  type RunDto,
  type RunFailureCode,
} from '@murr/contracts/daemon/chats';

import type { NewChatItem } from '../../application/ports/index.js';

export type Row = Record<string, SQLOutputValue>;

/** Поля, которые есть не у каждого вида записи. */
type ItemFields = Readonly<{
  status: string | null;
  author: string | null;
  text: string | null;
  title: string | null;
  description: string | null;
  options: string | null;
  selectedOptionId: string | null;
  questions: string | null;
  answers: string | null;
}>;

const NO_FIELDS: ItemFields = {
  status: null,
  author: null,
  text: null,
  title: null,
  description: null,
  options: null,
  selectedOptionId: null,
  questions: null,
  answers: null,
};

export const toRun = (row: Row): RunDto => {
  const run = {
    id: String(row.id),
    chatId: String(row.chat_id),
    position: Number(row.position),
    startedAt: String(row.started_at),
    endedAt: row.ended_at as string | null,
  };
  const status = row.status as RunStatus;
  return status === RunStatus.Failed
    ? {
        ...run,
        status,
        failureReason: row.failure_reason as string | null,
        ...(row.failure_code !== null && {
          failureCode: row.failure_code as RunFailureCode,
        }),
      }
    : { ...run, status };
};

/** То, что хранится не в строке чата, а следует из его run и записей. */
type ChatState = Pick<
  ChatDto,
  | 'latestRun'
  | 'latestMessage'
  | 'unknownMessageId'
  | 'latestAgentMessagePosition'
  | 'needsAnswer'
  | 'needsAnswerPosition'
>;

export const toChat = (row: Row, state: ChatState): ChatDto => ({
  ...state,
  id: String(row.id),
  agentId: String(row.agent_id),
  title: String(row.title),
  readPosition: Number(row.read_position),
  createdAt: String(row.created_at),
  updatedAt: String(row.updated_at),
  ...(row.archived_at !== null && { archivedAt: String(row.archived_at) }),
});

export const toItem = (row: Row): ChatItemDto => {
  const item = {
    id: String(row.id),
    chatId: String(row.chat_id),
    runId: String(row.run_id),
    position: Number(row.position),
    createdAt: String(row.created_at),
  };
  const kind = row.kind as Exclude<ChatItemKind, typeof ChatItemKind.Unknown>;

  switch (kind) {
    case ChatItemKind.Message: {
      const message = { ...item, kind, text: String(row.text) };
      const author = row.author as MessageAuthor;
      return author === MessageAuthor.Account
        ? { ...message, author, delivery: row.status as MessageDelivery }
        : { ...message, author, status: row.status as MessageStatus };
    }
    case ChatItemKind.Action:
      return {
        ...item,
        kind,
        status: row.status as ActionStatus,
        title: String(row.title),
      };
    case ChatItemKind.Approval: {
      const approval = {
        ...item,
        kind,
        title: String(row.title),
        description: row.description as string | null,
        options: JSON.parse(String(row.options)) as ApprovalOptionDto[],
      };
      const status = row.status as ApprovalStatus;
      return status === ApprovalStatus.Approved ||
        status === ApprovalStatus.Rejected
        ? {
            ...approval,
            status,
            selectedOptionId: String(row.selected_option_id),
          }
        : { ...approval, status };
    }
    case ChatItemKind.QuestionForm: {
      const questions = JSON.parse(String(row.questions)) as QuestionDto[];
      const form = { ...item, kind, questions };
      const status = row.status as QuestionFormStatus;
      return status === QuestionFormStatus.Answered
        ? {
            ...form,
            status,
            answers: JSON.parse(String(row.answers)) as QuestionAnswerDto[],
          }
        : { ...form, status };
    }
    case ChatItemKind.SessionLost:
    case ChatItemKind.WorkStopped:
      return { ...item, kind };
  }
};

export const toItemFields = (item: NewChatItem | ChatItemDto): ItemFields => {
  switch (item.kind) {
    case ChatItemKind.Message: {
      const { author, text } = item;
      const status =
        author === MessageAuthor.Account ? item.delivery : item.status;
      return { ...NO_FIELDS, status, author, text };
    }
    case ChatItemKind.Action:
      return { ...NO_FIELDS, status: item.status, title: item.title };
    case ChatItemKind.Approval:
      return {
        ...NO_FIELDS,
        status: item.status,
        title: item.title,
        description: item.description,
        options: JSON.stringify(item.options),
        selectedOptionId:
          'selectedOptionId' in item ? item.selectedOptionId : null,
      };
    case ChatItemKind.QuestionForm:
      return {
        ...NO_FIELDS,
        status: item.status,
        questions: JSON.stringify(item.questions),
        answers: 'answers' in item ? JSON.stringify(item.answers) : null,
      };
    case ChatItemKind.SessionLost:
    case ChatItemKind.WorkStopped:
      return NO_FIELDS;
  }
};
