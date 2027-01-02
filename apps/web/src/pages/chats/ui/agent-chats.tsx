import { MessageCircleIcon, PlusIcon, UnplugIcon } from 'lucide-react';
import type React from 'react';
import { generatePath, NavLink } from 'react-router';

import type { ChatDto } from '@murr/contracts/daemon/chats';
import { Skeleton } from '@murr/ui/primitives/skeleton';

import { Routes } from '../../../shared/config';
import { useLanguage, useMessages } from '../../../shared/i18n';
import { formatShortTime } from '../lib/format-time';
import { chatMark, isUnread } from '../model/chat-status';
import {
  ConnectionStatus,
  type ChatAgent,
  type Connection,
} from '../model/chats-source';

import { MarkBadge } from './mark-badge';

type Props = {
  agent: ChatAgent;
  chats: ChatDto[];
  isLoading: boolean;
  connection: Connection;
  openChatId: string | null;
};

const ENTRY_STEP_MS = 20;
const ICON_BOX = 'grid w-5 shrink-0 place-items-center';
const ROW =
  'flex h-7.5 items-center gap-2 rounded-md px-2 text-sm text-muted-foreground transition-colors duration-fast hover:bg-control hover:text-foreground focus-visible:-outline-offset-1 aria-[current=page]:bg-chat-selected aria-[current=page]:text-foreground pointer-coarse:h-11';

export const AgentChats: React.FC<Props> = (props) => {
  const { agent, chats, isLoading, connection, openChatId } = props;
  const t = useMessages('chats');
  const { locale } = useLanguage();
  const isOffline = connection.status === ConnectionStatus.Offline;

  return (
    <ul
      aria-label={t('chatsOf', { name: agent.name })}
      className='flex flex-col gap-0.5 py-1 pl-4'
    >
      <li className='animate-chat-entry'>
        <NavLink
          to={generatePath(Routes.NewChat, { agentId: agent.id })}
          className={ROW}
        >
          <span className={ICON_BOX}>
            <PlusIcon aria-hidden className='size-4' />
          </span>
          {t('newChat')}
        </NavLink>
      </li>
      {chats.map((chat, index) => {
        const mark = chatMark(chat);
        // The open chat is read as soon as the message ends.
        const isNew = isUnread(chat) && chat.id !== openChatId;

        return (
          <li
            key={chat.id}
            className='animate-chat-entry fill-mode-backwards'
            style={{ animationDelay: `${(index + 1) * ENTRY_STEP_MS}ms` }}
          >
            <NavLink
              to={generatePath(Routes.Chat, {
                agentId: agent.id,
                chatId: chat.id,
              })}
              className={ROW}
            >
              <span className={ICON_BOX}>
                {mark ? (
                  <MarkBadge mark={mark} />
                ) : (
                  <MessageCircleIcon aria-hidden className='size-4' />
                )}
              </span>
              <span
                className={`min-w-0 flex-1 truncate ${isNew ? 'font-medium text-foreground' : ''}`}
              >
                {chat.title}
              </span>
              <span className='shrink-0 text-[13px] text-muted-foreground'>
                {formatShortTime(chat.updatedAt, locale)}
              </span>
            </NavLink>
          </li>
        );
      })}
      {isOffline && !chats.length && agent.machine && (
        <li className='flex items-start gap-2 px-2 py-1 text-[13px]/4.5 text-muted-foreground'>
          <UnplugIcon aria-hidden className='mt-px size-4 shrink-0' />
          {t('offlineTitle', { machine: agent.machine.name })}
        </li>
      )}
      {isLoading && !isOffline && (
        <li role='status' aria-label={t('loading')} className='px-2 py-1.5'>
          <Skeleton className='bg-control-active h-4 w-3/4' />
        </li>
      )}
    </ul>
  );
};
