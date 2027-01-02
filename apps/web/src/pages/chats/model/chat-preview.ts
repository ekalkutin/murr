import {
  ChatItemKind,
  MessageAuthor,
  MessageStatus,
  type ReceivedChatItemDto,
} from '@murr/contracts/daemon/chats';

import type { MachineChats } from './machine-chats';

const MARKDOWN_MARKS = /[*`#]+/g;

const endedText = (item: ReceivedChatItemDto): string | null => {
  if (item.kind !== ChatItemKind.Message) return null;
  const isStreaming =
    item.author === MessageAuthor.Agent &&
    item.status === MessageStatus.Streaming;
  return isStreaming ? null : item.text;
};

/** The latest message in one line, `null` if none is loaded. */
export const chatPreview = (
  { items }: MachineChats,
  chatId: string,
): string | null => {
  let latest: { position: number; text: string } | null = null;
  for (const item of Object.values(items)) {
    if (item.chatId !== chatId) continue;
    const text = endedText(item);
    if (text && item.position >= (latest?.position ?? 0))
      latest = { position: item.position, text };
  }
  return (
    latest?.text.replace(MARKDOWN_MARKS, '').replace(/\s+/g, ' ').trim() || null
  );
};
