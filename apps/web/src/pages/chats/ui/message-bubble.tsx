import { CheckIcon, CopyIcon } from 'lucide-react';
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

const COPIED_MS = 2000;

export const MessageBubble: React.FC<Props> = React.memo((props) => {
  const { author, text, at, isPale = false, children } = props;
  const t = useMessages('chats');
  const { locale } = useLanguage();
  const [isCopied, setIsCopied] = useState(false);
  const isOwn = author === MessageAuthor.Account;

  useEffect(() => {
    if (!isCopied) return;
    const timer = setTimeout(() => setIsCopied(false), COPIED_MS);
    return () => clearTimeout(timer);
  }, [isCopied]);

  const copy = async () => {
    await navigator.clipboard.writeText(text);
    setIsCopied(true);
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
              className={`rounded-chat-bubble! border-0 text-[15px]/relaxed ${
                isOwn
                  ? `bg-chat-own! whitespace-pre-wrap text-chat-own-foreground! transition-opacity ${isPale ? 'opacity-60' : ''}`
                  : 'bg-chat-agent! text-foreground!'
              }`}
            >
              {isOwn && <span className='sr-only'>{t('you')}: </span>}
              {isOwn ? text : <MarkdownText>{text}</MarkdownText>}
            </BubbleContent>
          </Bubble>
          <div
            className={`flex shrink-0 items-center gap-1 pb-1.5 text-xs text-muted-foreground opacity-0 transition-opacity group-focus-within/bubble-row:opacity-100 group-hover/bubble-row:opacity-100 pointer-coarse:hidden ${isOwn ? 'flex-row-reverse' : ''}`}
          >
            <Button
              variant='ghost'
              size='icon-sm'
              aria-label={isCopied ? t('copied') : t('copy')}
              onClick={() => void copy()}
            >
              {isCopied ? <CheckIcon /> : <CopyIcon />}
            </Button>
            <time dateTime={at}>{formatTime(at, locale)}</time>
          </div>
        </div>
        {children}
      </MessageContent>
    </Message>
  );
});
