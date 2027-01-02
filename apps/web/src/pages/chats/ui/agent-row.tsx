import type React from 'react';

import type { ChatDto } from '@murr/contracts/daemon/chats';

import { useLanguage } from '../../../shared/i18n';
import { AgentAvatar } from '../../../shared/ui';
import { formatShortTime } from '../lib/format-time';
import { agentMark, isUnread } from '../model/chat-status';
import {
  ConnectionStatus,
  type ChatAgent,
  type Connection,
} from '../model/chats-source';

import { MarkBadge } from './mark-badge';

type Props = {
  agent: ChatAgent;
  /** The latest first. */
  chats: ChatDto[];
  connection: Connection;
  isSelected: boolean;
  isOpen: boolean;
  onClick: () => void;
};

export const AgentRow: React.FC<Props> = (props) => {
  const { agent, chats, connection, isSelected, isOpen, onClick } = props;
  const { locale } = useLanguage();
  const [latest] = chats;
  const mark = agentMark(chats);
  const isOffline = connection.status === ConnectionStatus.Offline;

  return (
    <button
      type='button'
      aria-expanded={isOpen}
      onClick={onClick}
      className={`flex h-15.5 w-full items-center gap-2 rounded-lg p-2 text-left transition-colors duration-fast focus-visible:-outline-offset-1 ${isSelected ? 'bg-chat-selected' : 'hover:bg-control'}`}
    >
      <span className={`relative shrink-0 ${isOffline ? 'opacity-50' : ''}`}>
        <AgentAvatar avatar={agent.avatar} className='size-11.5' />
        {mark && (
          <MarkBadge
            mark={mark}
            unreadCount={chats.filter(isUnread).length}
            className='absolute -right-0.75 -bottom-0.75 ring-2 ring-background'
          />
        )}
      </span>
      <span className='flex min-w-0 flex-1 flex-col'>
        <span className='flex items-baseline gap-2'>
          <span className='min-w-0 flex-1 truncate text-[15px]/5 font-medium'>
            {agent.name}
          </span>
          {latest && (
            <span className='shrink-0 text-[13px] text-muted-foreground'>
              {formatShortTime(latest.updatedAt, locale)}
            </span>
          )}
        </span>
        <span className='truncate text-sm/5 text-muted-foreground'>
          {latest?.title ?? agent.description}
        </span>
      </span>
    </button>
  );
};
