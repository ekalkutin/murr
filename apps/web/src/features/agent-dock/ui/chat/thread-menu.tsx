import type React from 'react';

import { FrostedDropdownMenuContent } from '@murr/ui/components/frosted-menu';
import {
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@murr/ui/primitives/dropdown-menu';

import { MAIN_THREAD_ID, type AgentThread } from '../../../../entities/agent';
import { useLanguage, useMessages } from '../../../../shared/i18n';
import { DockIcon } from '../../../../shared/ui/dock-icons';
import dockStyles from '../agent-dock.module.css';
import { FadingList } from '../fading-list';

const shortTime = (time: number, locale: string) => {
  const date = new Date(time);
  const today = date.toDateString() === new Date().toDateString();
  return date.toLocaleString(
    locale,
    today
      ? { hour: '2-digit', minute: '2-digit' }
      : { month: 'short', day: 'numeric' },
  );
};

type Props = {
  threads: AgentThread[];
  openThread: AgentThread;
  onOpen: (threadId: string) => void;
  onStart: () => void;
};

export const ThreadMenu: React.FC<Props> = (props) => {
  const { threads, openThread, onOpen, onStart } = props;
  const t = useMessages('agentDock');
  const { locale } = useLanguage();
  const isCurrent = (id: string) => id === openThread.id || undefined;
  const others = threads
    .filter(({ id }) => id !== MAIN_THREAD_ID)
    .toSorted((a, b) => b.updatedAt - a.updatedAt);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-description={t('changeChat')}
        className={`${dockStyles.round} -my-0.5 -ml-1.5 flex max-w-full items-center gap-1 self-start rounded-md px-1.5 py-0.5 text-[13px]/4.5 text-(--dock-muted) hover:bg-(--dock-control-hover) hover:text-foreground aria-expanded:bg-(--dock-control-hover) aria-expanded:text-foreground`}
      >
        <span className='truncate'>{openThread.title ?? t('mainChat')}</span>
        <DockIcon name='chevron-down' className='size-3 shrink-0' />
      </DropdownMenuTrigger>
      <FrostedDropdownMenuContent
        align='start'
        sideOffset={4}
        className='w-80! max-w-80!'
      >
        <DropdownMenuItem
          aria-current={isCurrent(MAIN_THREAD_ID)}
          onClick={() => onOpen(MAIN_THREAD_ID)}
        >
          <DockIcon name='message-square' />
          {t('mainChat')}
          {isCurrent(MAIN_THREAD_ID) && <DockIcon name='check' trailing />}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onStart}>
          <DockIcon name='message-circle-plus' />
          {t('newChat')}
        </DropdownMenuItem>
        {others.length > 0 && <DropdownMenuSeparator />}
        {others.length > 0 && (
          <FadingList className='max-h-80'>
            {others.map(({ id, title, updatedAt }) => (
              <DropdownMenuItem
                key={id}
                aria-current={isCurrent(id)}
                onClick={() => onOpen(id)}
              >
                <span className='min-w-0 flex-1 truncate'>{title}</span>
                <span className='min-w-11 text-end text-[13px] text-(--dock-muted) tabular-nums'>
                  {shortTime(updatedAt, locale)}
                </span>
              </DropdownMenuItem>
            ))}
          </FadingList>
        )}
      </FrostedDropdownMenuContent>
    </DropdownMenu>
  );
};
