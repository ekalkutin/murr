import { MessageCircleIcon } from 'lucide-react';
import type React from 'react';
import { generatePath, Link } from 'react-router';

import { RunStatus, type ChatDto } from '@murr/contracts/daemon/chats';

import { Routes } from '../../../shared/config';
import { useLanguage, useMessages } from '../../../shared/i18n';
import { AgentAvatar } from '../../../shared/ui';
import { formatShortTime } from '../lib/format-time';
import { chatMark } from '../model/chat-status';
import type { ChatAgent } from '../model/chats-source';

import { MARK_LABELS, MarkBadge } from './mark-badge';

type Props = {
  agent: ChatAgent;
  chat: ChatDto;
};

export const AllChatsRow: React.FC<Props> = (props) => {
  const { agent, chat } = props;
  const t = useMessages('chats');
  const { locale } = useLanguage();
  const mark = chatMark(chat);
  const restStatus =
    chat.latestRun.status === RunStatus.Cancelled
      ? 'statusStopped'
      : 'statusDone';

  return (
    <Link
      to={generatePath(Routes.Chat, { agentId: agent.id, chatId: chat.id })}
      className='flex min-h-10 items-center gap-3 rounded-md px-2 py-1.5 text-[15px]/5 transition-colors duration-fast hover:bg-control focus-visible:-outline-offset-1'
    >
      {/* The status next to it says the same in words. */}
      <span aria-hidden className='grid w-5 shrink-0 place-items-center'>
        {mark ? (
          <MarkBadge mark={mark} />
        ) : (
          <MessageCircleIcon className='size-4 text-muted-foreground' />
        )}
      </span>
      <span className='flex min-w-0 flex-1 flex-col md:flex-row md:items-center md:gap-3'>
        <span className='min-w-0 truncate md:flex-1'>{chat.title}</span>
        <span className='truncate text-[13px] text-muted-foreground md:shrink-0'>
          {t(mark ? MARK_LABELS[mark] : restStatus)}
        </span>
      </span>
      <span className='shrink-0 text-[13px] text-muted-foreground tabular-nums'>
        {formatShortTime(chat.updatedAt, locale)}
      </span>
      <span className='flex w-20 shrink-0 items-center gap-1.5 text-[13px] text-muted-foreground md:w-32'>
        <AgentAvatar avatar={agent.avatar} className='size-4.5 shrink-0' />
        <span className='truncate'>{agent.name}</span>
      </span>
    </Link>
  );
};
