import type React from 'react';
import { useMemo } from 'react';

import type { ChatDto } from '@murr/contracts/daemon/chats';

import { useLanguage, useMessages } from '../../../shared/i18n';
import { AgentAvatar, AvatarMotion } from '../../../shared/ui';
import { formatShortTime } from '../lib/format-time';
import { agentMood } from '../model/agent-mood';
import { chatPreview } from '../model/chat-preview';
import { agentMark, ChatMark, isUnread } from '../model/chat-status';
import type { ChatAgent } from '../model/chats-source';
import type { MachineChats } from '../model/machine-chats';
import { useLatestItems } from '../model/use-latest-items';

import { MarkBadge } from './mark-badge';

type Props = {
  agent: ChatAgent;
  state: MachineChats;
  chats: ChatDto[];
  openChatId: string | null;
  isSelected: boolean;
  onOpen: () => void;
};

export const AgentRow: React.FC<Props> = (props) => {
  const { agent, state, chats, openChatId, isSelected, onOpen } = props;
  const { mainChatId } = agent;
  const t = useMessages('chats');
  const { locale } = useLanguage();
  const main = chats.find(({ id }) => id === mainChatId);
  const mark = agentMark(state, chats);
  const unreadCount = chats.filter(isUnread).length;
  const isUnreadElsewhere =
    mark === ChatMark.Unread && !(main && isUnread(main));
  const { isConnectionLost } = state;
  const preview = useMemo(
    () => chatPreview(state, mainChatId),
    [state, mainChatId],
  );
  // The open chat loads itself.
  useLatestItems(
    state,
    agent.machine?.id,
    openChatId === mainChatId ? undefined : main,
  );

  return (
    <button
      type='button'
      aria-current={isSelected || undefined}
      onClick={onOpen}
      className={`flex h-15.5 w-full items-center gap-2 rounded-lg p-2 text-left transition-colors duration-fast focus-visible:-outline-offset-1 ${isSelected ? 'chat-selected-row' : 'hover:bg-control'}`}
    >
      <span
        className={`relative shrink-0 ${isConnectionLost ? 'opacity-50' : ''}`}
      >
        <AgentAvatar
          avatar={agent.avatar}
          mood={agentMood(state, chats)}
          changesFaces
          motion={AvatarMotion.Lively}
          className='size-11.5'
        />
        {mark && (
          <MarkBadge
            mark={mark}
            unreadCount={unreadCount}
            className='absolute -right-0.75 -bottom-0.75 ring-2 ring-background'
          />
        )}
      </span>
      <span className='flex min-w-0 flex-1 flex-col'>
        <span className='flex items-baseline gap-2'>
          <span className='min-w-0 flex-1 truncate text-[15px]/5 font-medium'>
            {agent.name}
            {isConnectionLost && (
              <span className='sr-only'>, {t('agentOffline')}</span>
            )}
          </span>
          {main && (
            <span className='shrink-0 text-[13px] text-muted-foreground'>
              {formatShortTime(main.updatedAt, locale)}
            </span>
          )}
        </span>
        <span className='truncate text-sm/5 text-muted-foreground'>
          {isUnreadElsewhere
            ? t('unreadInChats', { count: unreadCount })
            : (preview ?? agent.description)}
        </span>
      </span>
    </button>
  );
};
