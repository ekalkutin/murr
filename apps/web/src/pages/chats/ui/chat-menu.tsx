import { ChevronDownIcon, MessageCircleIcon, PlusIcon } from 'lucide-react';
import React from 'react';
import { generatePath, Link } from 'react-router';

import type { ChatDto } from '@murr/contracts/daemon/chats';
import { Button } from '@murr/ui/primitives/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@murr/ui/primitives/dropdown-menu';

import { Routes } from '../../../shared/config';
import { useLanguage, useMessages } from '../../../shared/i18n';
import { formatShortTime } from '../lib/format-time';
import { agentMark, chatMark, isUnread } from '../model/chat-status';

import { MarkBadge } from './mark-badge';

type Props = {
  agentId: string;
  /** All but the main one, the latest first. */
  chats: ChatDto[];
  /** Chats that have a tab on screen. */
  shownIds: string[];
  openChatId: string | null;
  /** On a phone the button takes the place of tabs and shows the open chat. */
  openTitle?: string;
};

/** The way to every chat of the agent, also to those with a closed tab. */
export const ChatMenu: React.FC<Props> = (props) => {
  const { agentId, chats, shownIds, openChatId, openTitle } = props;
  const t = useMessages('chats');
  const { locale } = useLanguage();
  const hidden = chats.filter(({ id }) => !shownIds.includes(id));
  const hiddenMark = agentMark(hidden);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant='ghost'
            size='sm'
            className={`h-7 min-w-0 shrink gap-1 px-1.5 text-sm ${openTitle ? 'bg-transparent! font-normal' : 'text-navigation'}`}
            title={t('allChatsOfAgent')}
          />
        }
      >
        {openTitle ? (
          <React.Fragment>
            <MessageCircleIcon aria-hidden className='size-3.5' />
            <span className='truncate'>{openTitle}</span>
          </React.Fragment>
        ) : (
          <span className='sr-only'>{t('allChatsOfAgent')}</span>
        )}
        {hiddenMark && (
          <MarkBadge
            mark={hiddenMark}
            unreadCount={hidden.filter(isUnread).length}
          />
        )}
        {!openTitle && hidden.length > 0 && (
          <span className='font-normal'>
            {t('moreChats', { count: hidden.length })}
          </span>
        )}
        <ChevronDownIcon aria-hidden className='size-3.5' />
      </DropdownMenuTrigger>
      <DropdownMenuContent className='w-80 max-w-[calc(100vw-1rem)]'>
        <DropdownMenuItem
          render={<Link to={generatePath(Routes.NewChat, { agentId })} />}
        >
          <PlusIcon aria-hidden />
          {t('newChat')}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {chats.map((chat) => {
          const mark = chatMark(chat);

          return (
            <DropdownMenuItem
              key={chat.id}
              className='gap-2 aria-[current=page]:bg-control-active pointer-coarse:min-h-10'
              aria-current={chat.id === openChatId ? 'page' : undefined}
              render={
                <Link
                  to={generatePath(Routes.Chat, { agentId, chatId: chat.id })}
                />
              }
            >
              <span className='min-w-0 flex-1 truncate'>{chat.title}</span>
              {mark && <MarkBadge mark={mark} />}
              <span className='min-w-11 text-right text-[13px] text-muted-foreground tabular-nums'>
                {formatShortTime(chat.updatedAt, locale)}
              </span>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
