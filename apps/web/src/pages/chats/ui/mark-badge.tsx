import type React from 'react';

import { useMessages } from '../../../shared/i18n';
import { ChatMark } from '../model/chat-status';

export const MARK_LABELS = {
  [ChatMark.NeedsAnswer]: 'markNeedsAnswer',
  [ChatMark.Broken]: 'markBroken',
  [ChatMark.Working]: 'markWorking',
  [ChatMark.Unread]: 'markUnread',
} as const;

const COLORS: Record<ChatMark, string> = {
  [ChatMark.NeedsAnswer]: 'bg-warning text-black',
  [ChatMark.Broken]: 'bg-destructive text-background',
  [ChatMark.Working]: 'bg-control-active text-foreground',
  [ChatMark.Unread]: 'bg-chat-accent text-white',
};

const DOT_DELAYS_MS = [0, 160, 320];

type Props = {
  mark: ChatMark;
  unreadCount?: number;
  className?: string;
};

export const MarkBadge: React.FC<Props> = (props) => {
  const { mark, unreadCount = 1, className = '' } = props;
  const t = useMessages('chats');

  return (
    <span
      role='img'
      aria-label={t(MARK_LABELS[mark])}
      className={`grid h-4 min-w-4 shrink-0 place-items-center rounded-full px-1 text-[11px]/4 font-semibold ${COLORS[mark]} ${className}`}
    >
      {mark === ChatMark.NeedsAnswer && '?'}
      {mark === ChatMark.Broken && '!'}
      {mark === ChatMark.Unread && unreadCount}
      {mark === ChatMark.Working && (
        <span className='flex gap-0.5'>
          {DOT_DELAYS_MS.map((delay) => (
            <span
              key={delay}
              className='size-0.75 animate-chat-dot rounded-full bg-current'
              style={{ animationDelay: `${delay}ms` }}
            />
          ))}
        </span>
      )}
    </span>
  );
};
