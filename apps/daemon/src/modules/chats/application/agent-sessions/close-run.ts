import {
  ChatItemKind,
  MessageDelivery,
  QuestionFormStatus,
  RunStatus,
  type RunDto,
} from '@murr/contracts/daemon/chats';

import {
  closeItem,
  isWorking,
  type OpenItem,
  type RunResult,
  type UnansweredForm,
} from '../../domain/chat-rules.js';
import type { ChatStore, PendingMessage } from '../ports/index.js';

type ReadStreamedText = (messageId: string) => string | undefined;

/** Вызывается внутри `store.write()`. */
export const closeForms = (
  store: ChatStore,
  forms: readonly UnansweredForm[],
  status: typeof QuestionFormStatus.Skipped | typeof QuestionFormStatus.Expired,
): void => {
  for (const form of forms) store.saveItem({ ...form, status });
};

/**
 * Вызывается внутри `store.write()`. Одобрения закрывает, только если закончилась
 * и сессия: иначе ответа может ждать субагент, который работает в фоне. Сам
 * runtime сообщит, когда запрос ему больше не нужен.
 */
export const closeRun = (
  store: ChatStore,
  { id, chatId, position, startedAt }: RunDto,
  result: RunResult,
  {
    readStreamedText = () => undefined,
    isSessionOpen = false,
  }: Readonly<{
    readStreamedText?: ReadStreamedText;
    isSessionOpen?: boolean;
  }> = {},
): void => {
  closeItems(
    store,
    store
      .listOpenItems(chatId)
      .filter(({ kind }) => !isSessionOpen || kind !== ChatItemKind.Approval),
    result,
    readStreamedText,
  );

  // Агент мог закончить run, не дожидаясь ответа: он ещё пригодится.
  if (result.status !== RunStatus.Completed)
    closeForms(
      store,
      store.listPendingForms(chatId).filter(({ runId }) => runId === id),
      QuestionFormStatus.Expired,
    );

  const endedAt = new Date().toISOString();
  store.saveRun({ id, chatId, position, startedAt, endedAt, ...result });
};

const closeItems = (
  store: ChatStore,
  items: readonly OpenItem[],
  result: RunResult,
  readStreamedText: ReadStreamedText = () => undefined,
): void => {
  const withStreamedText = (item: OpenItem): OpenItem =>
    item.kind === ChatItemKind.Message
      ? { ...item, text: readStreamedText(item.id) ?? item.text }
      : item;

  for (const item of items)
    store.saveItem(closeItem(withStreamedText(item), result.status));
};

/**
 * Сессии больше нет: закрывает всё, что без неё не закончится. Вызывается внутри
 * `store.write()`.
 */
export const settleChat = (
  store: ChatStore,
  chatId: string,
  result: RunResult,
  readStreamedText?: ReadStreamedText,
): void => {
  giveUpDelivery(store, store.listPendingMessages(chatId));
  const run = store.findLatestRun(chatId);
  if (run && isWorking(run)) closeRun(store, run, result, { readStreamedText });
  closeAgentItems(store, chatId, result, readStreamedText);
};

/** Закрывает всё, чего агент без сессии не закончит. Сообщений ему не касается. */
export const closeAgentItems = (
  store: ChatStore,
  chatId: string,
  result: RunResult,
  readStreamedText?: ReadStreamedText,
): void => {
  closeItems(store, store.listOpenItems(chatId), result, readStreamedText);
  closeForms(store, store.listPendingForms(chatId), QuestionFormStatus.Expired);
};

/** Больше не пытается передать эти сообщения. Вызывается внутри `store.write()`. */
export const giveUpDelivery = (
  store: ChatStore,
  messages: readonly PendingMessage[],
): void => {
  for (const { message, isSending } of messages)
    store.saveItem({
      ...message,
      delivery: isSending
        ? MessageDelivery.Unknown
        : MessageDelivery.Undelivered,
    });
};
