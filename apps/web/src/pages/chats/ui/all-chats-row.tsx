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
      className='col-span-full grid min-h-10 grid-cols-subgrid items-center rounded-md px-2 py-1.5 text-[15px]/5 transition-colors duration-fast hover:bg-control focus-visible:-outline-offset-1'
    >
      {/* The status next to it says the same in words. */}
      <span aria-hidden className='grid w-5 shrink-0 place-items-center'>
        {mark ? (
          <MarkBadge mark={mark} />
        ) : (
          <MessageCircleIcon className='size-4 text-muted-foreground' />
        )}
      </span>
      <span className='flex min-w-0 flex-col md:contents'>
        <span className='min-w-0 truncate'>{chat.title}</span>
        <span className='truncate text-[13px] text-muted-foreground'>
          {t(mark ? MARK_LABELS[mark] : restStatus)}
        </span>
      </span>
      <span className='text-right text-[13px] text-muted-foreground tabular-nums'>
        {formatShortTime(chat.updatedAt, locale)}
      </span>
      <span className='flex max-w-20 items-center gap-1.5 text-[13px] text-muted-foreground md:max-w-36'>
        <AgentAvatar avatar={agent.avatar} className='size-4.5 shrink-0' />
        <span className='truncate'>{agent.name}</span>
      </span>
    </Link>
  );
};
