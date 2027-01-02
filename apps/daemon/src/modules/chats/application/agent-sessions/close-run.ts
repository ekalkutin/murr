import {
  ChatItemKind,
  MessageDelivery,
  QuestionFormStatus,
  RunStatus,
  type RunDto,
} from '@murr/contracts/daemon/chats';

import {
  closeItem,
  type OpenItem,
  type RunResult,
  type UnansweredForm,
} from '../../domain/chat-rules.js';
import type { ChatStore, PendingMessage } from '../ports/index.js';

/** Вызывается внутри `store.write()`. */
export const closeForms = (
  store: ChatStore,
  forms: readonly UnansweredForm[],
  status: typeof QuestionFormStatus.Skipped | typeof QuestionFormStatus.Expired,
): void => {
  for (const form of forms) store.saveItem({ ...form, status });
};

/** Вызывается внутри `store.write()`. */
export const closeRun = (
  store: ChatStore,
  { id, chatId, position }: RunDto,
  result: RunResult,
  readStreamedText: (messageId: string) => string | undefined = () => undefined,
): void => {
  const withStreamedText = (item: OpenItem): OpenItem =>
    item.kind === ChatItemKind.Message
      ? { ...item, text: readStreamedText(item.id) ?? item.text }
      : item;

  for (const item of store.listOpenItems(chatId))
    store.saveItem(closeItem(withStreamedText(item), result.status));

  // Агент мог закончить run, не дожидаясь ответа: он ещё пригодится.
  if (result.status !== RunStatus.Completed)
    closeForms(
      store,
      store.listPendingForms(chatId).filter(({ runId }) => runId === id),
      QuestionFormStatus.Expired,
    );

  store.saveRun({ id, chatId, position, ...result });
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
