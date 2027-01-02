import { MessageCircleIcon } from 'lucide-react';
import type React from 'react';
import { generatePath, NavLink } from 'react-router';

import type { ChatDto } from '@murr/contracts/daemon/chats';

import { Routes } from '../../../shared/config';
import { useLanguage, useMessages } from '../../../shared/i18n';
import { formatShortTime } from '../lib/format-time';
import { chatMark, isUnread } from '../model/chat-status';
import type { ChatAgent } from '../model/chats-source';

import { MarkBadge } from './mark-badge';

type Props = {
  agent: ChatAgent;
  chats: ChatDto[];
  openChatId: string | null;
};

const ENTRY_STEP_MS = 20;
const ICON_BOX = 'grid w-5 shrink-0 place-items-center';
const ROW =
  'flex h-7.5 items-center gap-2 rounded-md px-2 text-sm text-muted-foreground transition-colors duration-fast hover:bg-control hover:text-foreground focus-visible:-outline-offset-1 aria-[current=page]:bg-chat-selected aria-[current=page]:text-foreground pointer-coarse:h-11';

export const AgentChats: React.FC<Props> = (props) => {
  const { agent, chats, openChatId } = props;
  const t = useMessages('chats');
  const { locale } = useLanguage();

  return (
    <ul
      aria-label={t('chatsOf', { name: agent.name })}
      className='flex flex-col gap-0.5 py-1 pl-4'
    >
      {chats.map((chat, index) => {
        const mark = chatMark(chat);
        // The open chat is read as soon as the message ends.
        const isNew = isUnread(chat) && chat.id !== openChatId;

        return (
          <li
            key={chat.id}
            className='animate-chat-entry fill-mode-backwards'
            style={{ animationDelay: `${index * ENTRY_STEP_MS}ms` }}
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
    </ul>
  );
};
