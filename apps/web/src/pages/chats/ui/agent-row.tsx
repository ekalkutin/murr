import { ChevronDownIcon } from 'lucide-react';
import type React from 'react';
import { useMemo } from 'react';

import type { ChatDto } from '@murr/contracts/daemon/chats';

import { useLanguage, useMessages } from '../../../shared/i18n';
import { AgentAvatar } from '../../../shared/ui';
import { formatShortTime } from '../lib/format-time';
import { chatPreview } from '../model/chat-preview';
import { agentMark, ChatMark, isUnread } from '../model/chat-status';
import { ConnectionStatus, type ChatAgent } from '../model/chats-source';
import type { MachineChats } from '../model/machine-chats';
import { useLatestItems } from '../model/use-latest-items';

import { MarkBadge } from './mark-badge';

type Props = {
  agent: ChatAgent;
  state: MachineChats;
  chats: ChatDto[];
  openChatId: string | null;
  isSelected: boolean;
  hasSideChats: boolean;
  isExpanded: boolean;
  onToggle: () => void;
  onOpen: () => void;
};

export const AgentRow: React.FC<Props> = (props) => {
  const { agent, state, chats, openChatId, isSelected } = props;
  const { hasSideChats, isExpanded, onToggle, onOpen } = props;
  const { mainChatId } = agent;
  const t = useMessages('chats');
  const { locale } = useLanguage();
  const main = chats.find(({ id }) => id === mainChatId);
  const mark = agentMark(chats);
  const unreadCount = chats.filter(isUnread).length;
  const isUnreadElsewhere =
    mark === ChatMark.Unread && !(main && isUnread(main));
  const isOffline = state.connection.status === ConnectionStatus.Offline;
  const preview = useMemo(
    () => chatPreview(state, mainChatId),
    [state, mainChatId],
  );
  // An open side chat below is the selected one then.
  const isHighlighted =
    isSelected && !(isExpanded && openChatId && openChatId !== mainChatId);

  // The open chat loads itself.
  useLatestItems(
    state,
    agent.machine?.id,
    openChatId === mainChatId ? undefined : main,
  );

  return (
    <div className='group/agent relative'>
      <button
        type='button'
        aria-current={isSelected || undefined}
        onClick={onOpen}
        className={`flex h-15.5 w-full items-center gap-2 rounded-lg p-2 text-left transition-colors duration-fast focus-visible:-outline-offset-1 ${isHighlighted ? 'bg-chat-selected' : 'hover:bg-control'}`}
      >
        <span className={`relative shrink-0 ${isOffline ? 'opacity-50' : ''}`}>
          <AgentAvatar avatar={agent.avatar} className='size-11.5' />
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
            </span>
            {main && (
              <span
                className={`shrink-0 text-[13px] text-muted-foreground ${hasSideChats ? `pointer-fine:group-focus-within/agent:invisible pointer-fine:group-hover/agent:invisible ${isExpanded ? 'pointer-fine:invisible' : ''}` : ''}`}
              >
                {formatShortTime(main.updatedAt, locale)}
              </span>
            )}
          </span>
          <span
            className={`truncate text-sm/5 text-muted-foreground ${hasSideChats ? 'pointer-coarse:pr-9' : ''}`}
          >
            {isUnreadElsewhere
              ? t('unreadInChats', { count: unreadCount })
              : (preview ?? agent.description)}
          </span>
        </span>
      </button>
      {hasSideChats && (
        <button
          type='button'
          aria-expanded={isExpanded}
          aria-label={t('chatsOf', { name: agent.name })}
          onClick={onToggle}
          className={`absolute top-2 right-1.5 grid size-5.5 place-items-center rounded-sm text-muted-foreground transition-opacity hover:bg-control-hover hover:text-foreground pointer-coarse:top-auto pointer-coarse:right-0 pointer-coarse:bottom-0 pointer-coarse:size-9 ${isExpanded ? '' : 'pointer-fine:opacity-0 pointer-fine:group-focus-within/agent:opacity-100 pointer-fine:group-hover/agent:opacity-100'}`}
        >
          <ChevronDownIcon
            aria-hidden
            className={`size-4 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
          />
        </button>
      )}
    </div>
  );
};
