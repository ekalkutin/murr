import { CheckIcon, CopyIcon, XIcon } from 'lucide-react';
import React, { useEffect, useState } from 'react';

import { MessageAuthor } from '@murr/contracts/daemon/chats';
import { Bubble, BubbleContent } from '@murr/ui/primitives/bubble';
import { Button } from '@murr/ui/primitives/button';
import { Message, MessageContent } from '@murr/ui/primitives/message';

import { useLanguage, useMessages } from '../../../shared/i18n';
import { formatTime } from '../lib/format-time';

import { MarkdownText } from './markdown-text';

type Props = {
  author: MessageAuthor;
  text: string;
  at: string;
  isPale?: boolean;
  /** Under the bubble. */
  children?: React.ReactNode;
};

const COPY_RESULT_MS = 2000;

const CopyResult = { Copied: 'copied', Failed: 'copyFailed' } as const;
type CopyResult = (typeof CopyResult)[keyof typeof CopyResult];

const COPY_ICONS = {
  [CopyResult.Copied]: CheckIcon,
  [CopyResult.Failed]: XIcon,
};

export const MessageBubble: React.FC<Props> = React.memo((props) => {
  const { author, text, at, isPale = false, children } = props;
  const t = useMessages('chats');
  const { locale } = useLanguage();
  const [copyResult, setCopyResult] = useState<CopyResult | null>(null);
  const hasFailedToCopy = copyResult === CopyResult.Failed;
  const CopyStateIcon = copyResult ? COPY_ICONS[copyResult] : CopyIcon;
  const isOwn = author === MessageAuthor.Account;

  useEffect(() => {
    if (!copyResult) return;
    const timer = setTimeout(() => setCopyResult(null), COPY_RESULT_MS);
    return () => clearTimeout(timer);
  }, [copyResult]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopyResult(CopyResult.Copied);
    } catch {
      setCopyResult(CopyResult.Failed);
    }
  };

  return (
    <Message
      align={isOwn ? 'end' : 'start'}
      className={isOwn ? 'animate-chat-own-entry' : 'animate-chat-entry'}
    >
      <MessageContent className='gap-1'>
        <div
          className={`group/bubble-row flex w-full items-end gap-1.5 ${isOwn ? 'flex-row-reverse' : ''}`}
        >
          <Bubble
            align={isOwn ? 'end' : 'start'}
            className='max-w-chat-bubble!'
          >
            <BubbleContent
              // The delay is for a message that is sent at once: it never turns pale.
              className={`rounded-chat-bubble! border-0 text-[15px]/relaxed ${
                isOwn
                  ? `whitespace-pre-wrap transition-colors ${isPale ? 'bg-chat-own-pale! text-chat-own-pale-foreground! delay-300 starting:bg-chat-own! starting:text-chat-own-foreground!' : 'bg-chat-own! text-chat-own-foreground!'}`
                  : 'bg-chat-agent! text-foreground!'
              }`}
            >
              {isOwn && <span className='sr-only'>{t('you')}: </span>}
              {isOwn ? text : <MarkdownText>{text}</MarkdownText>}
            </BubbleContent>
          </Bubble>
          <div
            className={`flex shrink-0 items-center gap-1 pb-1.5 text-xs text-muted-foreground transition-opacity ${hasFailedToCopy ? '' : 'opacity-0'} group-focus-within/bubble-row:opacity-100 group-hover/bubble-row:opacity-100 pointer-coarse:hidden ${isOwn ? 'flex-row-reverse' : ''}`}
          >
            <Button
              variant='ghost'
              size='icon-sm'
              aria-label={t(copyResult ?? 'copy')}
              onClick={() => void copy()}
            >
              <CopyStateIcon />
            </Button>
            {hasFailedToCopy ? (
              <span role='alert' className='text-destructive'>
                {t('copyFailed')}
              </span>
            ) : (
              <time dateTime={at}>{formatTime(at, locale)}</time>
            )}
          </div>
        </div>
        {children}
      </MessageContent>
    </Message>
  );
});
