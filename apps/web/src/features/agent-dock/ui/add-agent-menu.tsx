import type React from 'react';
import { useRef, useState } from 'react';

import { DockEdge } from '@murr/platform';
import { FrostedDropdownMenuContent } from '@murr/ui/components/frosted-menu';
import {
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@murr/ui/primitives/dropdown-menu';

import { AgentAvatar, type Agent } from '../../../entities/agent';
import { useMessages } from '../../../shared/i18n';
import { DockIcon } from '../../../shared/ui/dock-icons';
import { morphList } from '../lib/filter-morph';

import styles from './agent-dock.module.css';
import { FadingList } from './fading-list';

const SEARCH_FROM = 9;

type Props = {
  agents: Agent[];
  edge: DockEdge;
  onAdd: (agentId: string) => void;
  onOpenSettings: () => void;
};

export const AddAgentMenu: React.FC<Props> = (props) => {
  const { agents, edge, onAdd, onOpenSettings } = props;
  const t = useMessages('agentDock');
  const [query, setQuery] = useState('');
  const list = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const morphs = useRef<Animation[]>([]);

  const searchable = agents.length >= SEARCH_FROM;
  const text = query.trim().toLocaleLowerCase();
  const matches = agents.filter(({ name }) =>
    name.toLocaleLowerCase().includes(text),
  );

  const focusFirst = (choose: boolean) => {
    const row = list.current?.querySelector<HTMLElement>(
      '[role=menuitem]:not([data-disabled])',
    );
    row?.focus();
    if (choose) row?.click();
  };

  return (
    <DropdownMenu onOpenChange={(open) => open && setQuery('')}>
      <DropdownMenuTrigger
        aria-label={t('add')}
        className={`${styles.seatButton} ${styles.round}`}
      >
        <DockIcon name='plus' className='size-4' />
      </DropdownMenuTrigger>
      <FrostedDropdownMenuContent
        side={edge === DockEdge.Right ? 'left' : 'right'}
        align='end'
        sideOffset={12}
        className={`flex max-h-[min(560px,calc(100dvh-16px),var(--available-height))] flex-col ${searchable ? 'w-58' : ''}`}
        onFocus={({ target, currentTarget }) => {
          if (target === currentTarget) field.current?.focus();
        }}
      >
        {searchable && (
          <div className='relative -mx-1.5 -mt-1.5 mb-1 border-b border-(--dock-border) p-1'>
            <DockIcon
              name='search'
              className='pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-(--dock-muted)'
            />
            <input
              ref={field}
              value={query}
              aria-label={t('search')}
              placeholder={t('searchPlaceholder')}
              autoComplete='off'
              spellCheck={false}
              className='h-8 w-full bg-transparent pr-3 pl-8 text-[15px] outline-none! placeholder:text-(--dock-muted)'
              onChange={({ target }) => {
                morphs.current = morphList(list.current, morphs.current, () =>
                  setQuery(target.value),
                );
              }}
              onKeyDown={(event) => {
                if (event.key === 'Escape' || event.key === 'Tab') return;
                event.stopPropagation();
                if (event.nativeEvent.isComposing) return;
                const choose = event.key === 'Enter' && text !== '';
                if (!choose && event.key !== 'ArrowDown') return;
                event.preventDefault();
                focusFirst(choose);
              }}
            />
          </div>
        )}
        <FadingList ref={list} className='-mx-1.5 min-h-0 flex-auto px-1.5'>
          {matches.length === 0 && (
            <DropdownMenuItem disabled className='h-auto! whitespace-normal!'>
              {agents.length === 0
                ? t('allAdded')
                : t('noMatch', { query: query.trim() })}
            </DropdownMenuItem>
          )}
          {matches.map((agent) => (
            <DropdownMenuItem key={agent.id} onClick={() => onAdd(agent.id)}>
              <AgentAvatar agent={agent} size={20} />
              {agent.name}
            </DropdownMenuItem>
          ))}
        </FadingList>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={onOpenSettings}>
          <DockIcon name='settings' />
          {t('settings')}
        </DropdownMenuItem>
      </FrostedDropdownMenuContent>
    </DropdownMenu>
  );
};
