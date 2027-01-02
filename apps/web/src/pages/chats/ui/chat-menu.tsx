import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  ChevronDownIcon,
  MessageCircleIcon,
  PlusIcon,
} from 'lucide-react';
import React from 'react';
import { generatePath, Link } from 'react-router';

import type { ChatDto } from '@murr/contracts/daemon/chats';
import { Button } from '@murr/ui/primitives/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@murr/ui/primitives/dropdown-menu';

import { Routes } from '../../../shared/config';
import { useLanguage, useMessages } from '../../../shared/i18n';
import { formatShortTime } from '../lib/format-time';
import {
  chatMark,
  chatOfAgent,
  chatsMark,
  isArchived,
  isUnread,
} from '../model/chat-status';
import type { ChatAgent } from '../model/chats-source';
import type { MachineChats } from '../model/machine-chats';
import { useArchive } from '../model/use-archive';

import { MarkBadge } from './mark-badge';

type Props = {
  agent: ChatAgent;
  state: MachineChats;
  /** All but the main one and archived ones, the latest first. */
  chats: ChatDto[];
  archived: ChatDto[];
  /** Chats that have a tab on screen. */
  shownIds: string[];
  openChatId: string | null;
  /** On a phone the button takes the place of tabs and shows the open chat. */
  openTitle?: string;
};

const ROW = 'gap-2 pointer-coarse:min-h-10';
const TIME = 'min-w-11 text-right text-[13px] text-chat-quiet tabular-nums';

/** The way to every chat of the agent, also to those with a closed tab. */
export const ChatMenu: React.FC<Props> = (props) => {
  const { agent, state, chats, archived } = props;
  const { shownIds, openChatId, openTitle } = props;
  const agentId = agent.id;
  const t = useMessages('chats');
  const { locale } = useLanguage();
  const { archive, restore, canArchive, canRestore } = useArchive(agent, state);
  // Tabs have a menu of their own.
  const open =
    openTitle && openChatId ? chatOfAgent(state, agent, openChatId) : undefined;
  const hidden = chats.filter(({ id }) => !shownIds.includes(id));
  const hiddenMark = chatsMark(hidden);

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
            {open && isArchived(open) ? (
              <ArchiveIcon aria-hidden className='size-3.5' />
            ) : (
              <MessageCircleIcon aria-hidden className='size-3.5' />
            )}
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
        {chats.length > 0 && <DropdownMenuSeparator />}
        {chats.map((chat) => {
          const mark = chatMark(chat);

          return (
            <DropdownMenuItem
              key={chat.id}
              className={`${ROW} aria-[current=page]:bg-control-active`}
              aria-current={chat.id === openChatId ? 'page' : undefined}
              render={
                <Link
                  to={generatePath(Routes.Chat, { agentId, chatId: chat.id })}
                />
              }
            >
              <span className='min-w-0 flex-1 truncate'>{chat.title}</span>
              {mark && <MarkBadge mark={mark} />}
              <span className={TIME}>
                {formatShortTime(chat.updatedAt, locale)}
              </span>
            </DropdownMenuItem>
          );
        })}
        {(open || archived.length > 0) && <DropdownMenuSeparator />}
        {open && (
          <DropdownMenuItem
            className={ROW}
            disabled={isArchived(open) ? !canRestore(open) : !canArchive(open)}
            onClick={() => (isArchived(open) ? restore(open) : archive(open))}
          >
            {isArchived(open) ? (
              <ArchiveRestoreIcon aria-hidden />
            ) : (
              <ArchiveIcon aria-hidden />
            )}
            {isArchived(open) ? t('restore') : t('archive')}
          </DropdownMenuItem>
        )}
        {archived.length > 0 && (
          <DropdownMenuSub>
            <DropdownMenuSubTrigger className={ROW}>
              <ArchiveIcon aria-hidden />
              {t('sectionArchived')}
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className='w-72 max-w-[calc(100vw-1rem)]'>
              {archived.map((chat) => (
                <DropdownMenuItem
                  key={chat.id}
                  className={ROW}
                  render={
                    <Link
                      to={generatePath(Routes.Chat, {
                        agentId,
                        chatId: chat.id,
                      })}
                    />
                  }
                  onClick={() => restore(chat)}
                >
                  <span className='min-w-0 flex-1 truncate'>{chat.title}</span>
                  <span className={TIME}>
                    {formatShortTime(chat.archivedAt!, locale)}
                  </span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
